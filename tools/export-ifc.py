"""Bhaiva Studio geometry handoff through IfcOpenShell. IFC4, metric, concept only."""
import argparse
import json
import math
import sys
import uuid
from pathlib import Path
from collections import defaultdict
import numpy as np
import ifcopenshell
import ifcopenshell.api
import ifcopenshell.guid
import ifcopenshell.validate
from shapely.geometry import Polygon

def number(value, minimum=None, maximum=10000):
    if not isinstance(value, (int, float)) or isinstance(value, bool) or not math.isfinite(value):
        raise ValueError("Non-finite or missing metric value.")
    if abs(value) > maximum or minimum is not None and value < minimum:
        raise ValueError("An out-of-range metric value blocks IFC export.")
    return float(value)

def xy(point):
    return np.array([number(point["x"]), -number(point["y"])])

def guid(ns, text):
    return ifcopenshell.guid.compress(uuid.uuid5(ns, str(text)).hex)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("model", type=Path)
    ap.add_argument("output", type=Path)
    a = ap.parse_args()
    if a.model.stat().st_size > 12 * 1024 * 1024 or a.output.suffix.lower() != ".ifc":
        ap.error("Use a Bhaiva JSON backup below 12 MB and a .ifc output path.")
    m = json.loads(a.model.read_text(encoding="utf-8"))
    rev = m.get("rev")
    approval = m.get("approval")
    if m.get("schema") != 1 or not isinstance(approval, dict) or approval.get("rev") != rev or not m.get("confirmation") or not (m.get("calibration") or {}).get("verified") or m.get("roomsStale"):
        raise ValueError("Export an approved, calibrated model with reviewed room outlines.")
    if not m.get("walls") or len(m["walls"]) > 1200 or len(m.get("levels", [])) > 24 or len(m.get("openings", [])) > 1200 or len(m.get("rooms", [])) > 1200:
        raise ValueError("Unsupported model size or no modeled walls.")
    for c in m.get("dimensionChecks", []):
        w = next((o for o in m["walls"] if o["id"] == c["wall"]), None)
        if w is None or abs(np.linalg.norm(xy(w["a"])-xy(w["b"]))-number(c["expected"], .001))*1000 > number(c["toleranceMm"], 0, 1000)+1e-6:
            raise ValueError("A recorded wall check is unresolved or out of tolerance.")
    ns = uuid.UUID(m["id"])
    f = ifcopenshell.api.run("project.create_file", version="IFC4")
    def run(command, **kwargs):
        return ifcopenshell.api.run(command, f, **kwargs)
    def root(kind, key, name, **kw):
        ent=run("root.create_entity", ifc_class=kind, name=str(name)[:150], **kw)
        ent.GlobalId=guid(ns,key)
        return ent
    def placement(ent, x, y, z, angle=0):
        c,s=math.cos(angle),math.sin(angle)
        run("geometry.edit_object_placement",product=ent,matrix=np.array([[c,-s,0,x],[s,c,0,y],[0,0,1,z],[0,0,0,1]],dtype=float))
    def contain(ent,lev):
        run("spatial.assign_container",products=[ent],relating_structure=lev)
    project=root("IfcProject","project",m["name"])
    run("unit.assign_unit",units=[run("unit.add_si_unit",unit_type=k) for k in ["LENGTHUNIT","AREAUNIT","VOLUMEUNIT"]])
    model=run("context.add_context",context_type="Model")
    body=run("context.add_context",context_type="Model",context_identifier="Body",target_view="MODEL_VIEW",parent=model)
    site=root("IfcSite","site","Bhaiva concept site")
    building=root("IfcBuilding","building",m["name"])
    for child,parent in [(site,project),(building,site)]:
        run("aggregate.assign_object",products=[child],relating_object=parent)
        placement(child,0,0,0)
    pset=run("pset.add_pset",product=building,name="Bhaiva_Review")
    run("pset.edit_pset",pset=pset,properties={"SourceRevision":int(rev),"Scope":"Reviewed concept geometry only. Not for construction, permitting, or structural design."})
    levels={}
    for l in m["levels"]:
        z=number(l["z"],None,1000)
        ent=root("IfcBuildingStorey","level:"+l["id"],l["name"]);ent.Elevation=z
        run("aggregate.assign_object",products=[ent],relating_object=building);placement(ent,0,0,z)
        levels[l["id"]]=(ent,z,l)
    opening_map=defaultdict(list)
    for o in m.get("openings",[]):opening_map[o["wall"]].append(o)
    if set(opening_map)-{w["id"] for w in m["walls"]}:
        raise ValueError("An opening has no host wall.")
    def solid(ent,L,H,T,offset=0):
        rep=run("geometry.add_wall_representation",context=body,length=L,height=H,thickness=T,offset=offset)
        run("geometry.assign_representation",product=ent,representation=rep)
    for w in m["walls"]:
        level,z,l=levels[w["level"]]
        h=number(l["height"],.1,30);th=number(w["thickness"],.02,4)
        p,q=xy(w["a"]),xy(w["b"]);d=q-p;L=number(np.linalg.norm(d),.06)
        u=d/L;angle=math.atan2(u[1],u[0])
        e=root("IfcWall","wall:"+w["id"],"Wall "+w["id"][:8])
        contain(e,level);solid(e,L,h,th,-th/2);placement(e,*p,z,angle)
        cut=[]
        for o in opening_map[w["id"]]:
            off=number(o["offset"],0);ow=number(o["width"],.01,20);oh=number(o["height"],.01,20);sill=number(o["sill"],0,20)
            a0,b0=off-ow/2,off+ow/2
            if a0<-1e-7 or b0>L+1e-7 or sill+oh>h+1e-7 or any(a0<x[1]-1e-7 and b0>x[0]+1e-7 and sill<x[3]-1e-7 and sill+oh>x[2]+1e-7 for x in cut):
                raise ValueError("Invalid or overlapping wall opening.")
            cut.append((a0,b0,sill,sill+oh))
            at=p+u*a0
            opening=root("IfcOpeningElement","void:"+o["id"],"Opening "+o["id"][:8])
            solid(opening,ow,oh,th+.04,-(th+.04)/2);placement(opening,*at,z+sill,angle)
            run("feature.add_feature",feature=opening,element=e)
            k={"door":"IfcDoor","window":"IfcWindow"}[o["kind"]]
            e2=root(k,o["kind"]+":"+o["id"],o["kind"].capitalize()+" "+o["id"][:8])
            contain(e2,level)
            panel=min(.05,th)
            solid(e2,ow,oh,panel,-panel/2);placement(e2,*at,z+sill,angle)
            e2.OverallWidth=ow;e2.OverallHeight=oh
            run("feature.add_filling",opening=opening,element=e2)
    for r in m.get("rooms",[]):
        level,z,l=levels[r["level"]];th=number(l["slab"],.01,5)
        p=[xy(v).tolist() for v in r["polygon"]]
        shape=Polygon(p)
        if not shape.is_valid or shape.area<.01 or len(p)>1000:
            raise ValueError("A room slab has an invalid outline.")
        slab=root("IfcSlab","slab:"+r["id"],r["name"]+" modeled floor zone",predefined_type="FLOOR")
        contain(slab,level);placement(slab,0,0,z-th)
        profile=run("profile.add_arbitrary_profile",profile=p+[p[0]])
        rep=run("geometry.add_profile_representation",context=body,profile=profile,depth=th,cardinal_point=None)
        run("geometry.assign_representation",product=slab,representation=rep)
    check=ifcopenshell.validate.json_logger()
    ifcopenshell.validate.validate(f,check)
    if check.statements:raise RuntimeError(f"IFC schema validation reported {len(check.statements)} issue(s): {check.statements[0].get('message','schema error')}")
    f.write(str(a.output))
    print(json.dumps({"schema":f.schema,"walls":len(f.by_type("IfcWall")),"doors":len(f.by_type("IfcDoor")),"windows":len(f.by_type("IfcWindow")),"slabs":len(f.by_type("IfcSlab")),"revision":rev,"scope":"concept geometry only"}))
if __name__ == "__main__":
    try:main()
    except (ValueError,KeyError,TypeError,OSError,RuntimeError) as exc:
        print(f"IFC export blocked: {exc}",file=sys.stderr);sys.exit(2)
