"""Offline source preparation only. Requires Python 3 and GDAL's osgeo module."""
from collections import defaultdict, Counter, namedtuple
import json
from pathlib import Path
import sys
from osgeo import ogr, osr
ogr.UseExceptions()
root = Path(__file__).resolve().parents[1]
config = json.loads((root/'scripts/network.json').read_text())
Edge = namedtuple('Edge', 'identity end name code key metres points')
out = root/'web/network'


def british_columbia(directory, area, alternate=False):
    source=ogr.Open(str(directory/'FWA_STREAM_NETWORKS_SP.gdb'))
    for group in area['groups'].split():
        layer=source.GetLayerByName(group)
        # Follow a side channel only when no main edge exits this exact node.
        layer.SetAttributeFilter("BLUE_LINE_KEY <> WATERSHED_KEY AND EDGE_TYPE IN (1100,1150,1300,1350,1400,1410,1425,1450,1475,2300)" if alternate else
                                 "BLUE_LINE_KEY = WATERSHED_KEY AND EDGE_TYPE IN (1000,1050,1200,1250,1400,1410,1425,1450,1475,2000)")
        for row in layer:
            line=row.GetGeometryRef()
            if not line or line.GetGeometryCount()!=1:
                continue
            line=line.GetGeometryRef(0)
            points=line.GetPoints()
            if len(points)<2:
                continue
            # The source route starts at the downstream end.
            down,up=points[0][:2],points[-1][:2]
            if not row['BLUE_LINE_KEY'] or down==up:
                continue
            # Store the layer and FID, reading geometry only for retained paths.
            yield up, Edge(int(row['LINEAR_FEATURE_ID']),down,row['GNIS_NAME'] or '',group,
                           int(row['BLUE_LINE_KEY']),row['LENGTH_METRE'],row.GetFID())


def atlantic(directory, area):
    for group in area['groups'].split():
        ds=ogr.Open(str(directory/f'chn_rhc_{group}.gpkg'))
        for row in ds.GetLayerByName("flowline"):
            if row['feature_type_en']=='coastline':
                yield row['to_node'],None
                yield row['from_node'],None
            elif row['flow_direction']==1 and row['flow_priority']==1 and not row['isolated']:
                yield row['from_node'], Edge(row['feature_id'], row['to_node'],
                    row['name_en'] or row['name_fr'] or '',group,row['mainstem_id'] or row['flowpath_id'],
                    row['length_km']*1000,row.GetFID())


def collect(area,directory):
    graph,starts,coast={},defaultdict(set),set()
    streams=british_columbia if area['source']=='FWA' else atlantic
    for node, edge in streams(directory,area):
        if edge is None:
            coast.add(node)
            continue
        if node in graph:
            graph[node]=None
        else:
            graph[node]=edge
        if edge.name:
            starts[edge.key,edge.name].add(node)
    print('network',len(graph),'branches',sum(x is None for x in graph.values()),'names',len(starts),flush=True)
    return supplement(directory,area,graph,starts,coast)


def supplement(directory,area,graph,starts,coast):
    if area['source']=='FWA':
        extra={}
        for node,edge in british_columbia(directory,area,True):
            if node not in graph:
                extra[node]=None if node in extra else edge
        graph.update(extra)
    return graph,starts,coast


def paths(graph, starts, coast):
    """One longest named run per source channel ID. Preserve splits as stops."""
    used=set()
    sources=[]
    for (key,name),pool in sorted(starts.items(),key=lambda pair:str(pair[0])):
        heads=pool-set(graph[n].end for n in pool if graph[n])
        def run(node):
            seen=set()
            length=0
            while node in pool and node not in seen and graph.get(node):
                seen.add(node)
                length+=graph[node].metres
                node=graph[node].end
            return length
        if not heads:
            continue
        origin=max(sorted(heads),key=run)
        if run(origin)<=0:
            continue
        node=origin
        seen=set()
        while node not in seen and graph.get(node) and node not in used:
            seen.add(node)
            node=graph[node].end
        if node in seen:  # never follow a cycle
            continue
        used.update(seen)
        sources.append(origin)
    return sources,used


def materialize(directory,area,graph,starts,coast):
    bc=area['source']=='FWA'
    datasets={}
    if bc:
        db=ogr.Open(str(directory/'FWA_STREAM_NETWORKS_SP.gdb'))
        layers={g:db.GetLayerByName(g) for g in area['groups'].split()}
        new=osr.SpatialReference()
        new.ImportFromEPSG(4326)
        new.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
        transform=osr.CoordinateTransformation(next(iter(layers.values())).GetSpatialRef(),new)
    else:
        for group in area['groups'].split():
            datasets[group]=ogr.Open(str(directory/f'chn_rhc_{group}.gpkg'))
            for f in datasets[group].GetLayerByName('hydrolocation'):
                if f['is_watershed_outlet'] and f['terminal_flag']:
                    coast.add(f['feature_id'])
        layers={g:db.GetLayerByName('flowline') for g,db in datasets.items()}

    sources,used=paths(graph,starts,coast)
    incoming=Counter(graph[n].end for n in used)
    cuts=set(sources)
    for node in used:
        link=graph[node]
        after=link.end
        if after in used and (incoming[after]!=1 or link.name!=graph[after].name or link.code!=graph[after].code):
            cuts.add(after)
    def points(edge):
        row=layers[edge.code].GetFeature(edge.points)
        geom=row.GetGeometryRef()
        if bc:
            geom=geom.GetGeometryRef(0)
        xy=[p[:2] for p in geom.GetPoints()]
        return xy[::-1] if bc else xy

    legs={}
    for node in sorted(cuts,key=lambda n:graph[n].identity):
        edge=graph[node]
        cursor=node
        metres=0
        count=0
        line=ogr.Geometry(ogr.wkbLineString)
        while True:
            part=graph[cursor]
            for x,y in points(part):
                line.AddPoint_2D(x,y)
            metres+=part.metres
            count+=1
            cursor=part.end
            if cursor in cuts or cursor not in used:
                break
        if cursor in cuts:
            follower=str(graph[cursor].identity)
        elif cursor in coast:
            follower='coast' if bc else 'outlet'
        elif cursor in graph:
            follower='fork'
        else:
            follower='end'
        shape=line.Simplify(area['tolerance'])
        if bc:
            shape.Transform(transform)
        coords=[round(num*1e5) for pt in shape.GetPoints() for num in pt[:2]]
        if len(coords)<4:
            raise ValueError('empty reach')
        legs[str(edge.identity)]=[edge.name,edge.code,round(metres,2),follower,coords,count]
    return dict(title=area['title'],source=area['source'],starts=sorted(str(graph[n].identity) for n in sources),legs=legs)


def write(directory,region,raw):
    data=materialize(directory,config[region],*raw)
    print(region,len(data['starts']),len(data['legs']),Counter(e[3] for e in data['legs'].values() if e[3] not in data['legs']),flush=True)
    (out/f'{region}.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')


if __name__=='__main__':
    directory=Path(sys.argv[1])
    for region in sys.argv[2:] or config:
        write(directory,region,collect(config[region],directory))
