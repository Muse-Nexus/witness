"""Blender renders of the paper-note pile (og) and the app icon (icon).

  pip install bpy            # Blender as a Python module, or run inside Blender 5
  python notes.py og   quote.png og-scene.png 1600 840 110
  python notes.py icon icon.png  app-icon.png 1024 1024 110

quote.png and icon.png are 1500 x 1500 screenshots of textures/quote.html and
textures/icon.html: the words printed on the top note. They are fictional.
"""
import math, random, sys

import bpy
from mathutils import Vector

mode, texture, out = sys.argv[1:4]
W, H, spp = (int(a) for a in sys.argv[4:7])
def lin(h):
    h=h.lstrip('#'); v=[int(h[i:i+2],16)/255 for i in(0,2,4)]
    return tuple([c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4 for c in v]+[1])
PAL=dict(coral='#FF8379',aqua='#85CED1',orange='#FF9A3C',yellow='#F5DF4D',seafoam='#A8DDBD')
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=spp; sc.cycles.use_denoising=True
sc.cycles.use_adaptive_sampling=True; sc.cycles.adaptive_threshold=.03; sc.cycles.max_bounces=6
sc.render.resolution_x,sc.render.resolution_y,sc.render.resolution_percentage=W,H,100
sc.view_settings.view_transform='Standard'; sc.view_settings.look='None'
sc.render.image_settings.file_format='PNG'
def paper(name,hexc):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value=.85
    n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=9; n.inputs['Detail'].default_value=8
    r=nt.nodes.new('ShaderNodeMixRGB'); r.blend_type='MULTIPLY'; r.inputs[0].default_value=.10
    r.inputs[1].default_value=lin(hexc); nt.links.new(n.outputs['Fac'],r.inputs[2]); nt.links.new(r.outputs[0],b.inputs['Base Color'])
    f=nt.nodes.new('ShaderNodeTexNoise'); f.inputs['Scale'].default_value=140; f.inputs['Detail'].default_value=5
    bu=nt.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=.16; bu.inputs['Distance'].default_value=.01
    nt.links.new(f.outputs['Fac'],bu.inputs['Height']); nt.links.new(bu.outputs['Normal'],b.inputs['Normal'])
    try: b.inputs['Subsurface Weight'].default_value=.08; b.inputs['Subsurface Radius'].default_value=(.05,.04,.03)
    except KeyError: pass
    return m
M={k:paper(k,v) for k,v in PAL.items()}
def note(mat,loc,rot,w=2.0,h=2.0,curl=(.35,.2,0,.12),seed=0,rough=.012):
    """A sheet with rounded corners; each corner lifts by curl[i] (bl,br,tr,tl)."""
    rnd=random.Random(seed); n=72; verts=[];faces=[]; idx={}
    R=.12
    for j in range(n+1):
        for i in range(n+1):
            p,q=2*i/n-1,2*j/n-1; sq=max(abs(p),abs(q)); hw,hh=w/2,h/2
            if sq<1e-9: x=y=0.0
            else:
                dx,dy=p/sq*hw,q/sq*hh          # point on the sharp rectangle
                ax,ay=abs(dx),abs(dy)
                if ax>hw-R and ay>hh-R:        # pull corner points onto the arc, along the ray from the centre
                    L=math.hypot(ax,ay); ux,uy=ax/L,ay/L; cx,cy=hw-R,hh-R
                    B=ux*cx+uy*cy; t=B+math.sqrt(max(B*B-(cx*cx+cy*cy-R*R),0)); ax,ay=ux*t,uy*t
                x,y=math.copysign(ax,dx)*sq,math.copysign(ay,dy)*sq
            u,v=x/w+.5,y/h+.5
            z=0
            for (a,b,c) in ((0,0,curl[0]),(1,0,curl[1]),(1,1,curl[2]),(0,1,curl[3])):
                t=max(0,1-math.hypot(u-a,v-b)/.95); z+=c*t**2.4
            z+=rough*math.sin(u*5+seed)*math.cos(v*4+seed*1.7)
            verts.append((x,y,z)); idx[i,j]=len(verts)-1
    for j in range(n):
        for i in range(n): faces.append((idx[i,j],idx[i+1,j],idx[i+1,j+1],idx[i,j+1]))
    me=bpy.data.meshes.new('note'); me.from_pydata(verts,[],faces); me.update()
    uvl=me.uv_layers.new(name='UV')
    for lp in me.loops:
        vx=verts[lp.vertex_index]; uvl.data[lp.index].uv=(vx[0]/w+.5,vx[1]/h+.5)
    o=bpy.data.objects.new('note',me); sc.collection.objects.link(o); me.materials.append(M[mat])
    s=o.modifiers.new('s','SOLIDIFY'); s.thickness=.022; s.offset=1
    b=o.modifiers.new('e','EDGE_SPLIT'); b.split_angle=math.radians(35)
    for p in me.polygons: p.use_smooth=True
    o.location=loc; o.rotation_euler=rot; return o
def area(loc,target,size,energy,color=(1,1,1)):
    l=bpy.data.lights.new('a','AREA'); l.size=size; l.energy=energy; l.color=color
    o=bpy.data.objects.new('a',l); sc.collection.objects.link(o); o.location=loc
    o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True
bg=w.node_tree.nodes['Background']; bg.inputs[0].default_value=lin('#EAF7F6'); 
def floor(hexc,catcher):
    bpy.ops.mesh.primitive_plane_add(size=80); p=bpy.context.object
    if catcher: p.is_shadow_catcher=True
    m=bpy.data.materials.new('f'); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=lin(hexc); b.inputs['Roughness'].default_value=.95
    p.data.materials.append(m); return p
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
D=math.radians
def printed(path):
    m=paper('printed','#F5DF4D'); nt=m.node_tree; b=nt.nodes['Principled BSDF']
    t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(bpy.path.abspath(path)); t.extension='EXTEND'
    uv=nt.nodes.new('ShaderNodeUVMap'); uv.uv_map='UV'; nt.links.new(uv.outputs[0],t.inputs[0])
    for l in list(b.inputs['Base Color'].links): nt.links.remove(l)
    nt.links.new(t.outputs['Color'],b.inputs['Base Color']); return m
def look(p,t): co.location=p; co.rotation_euler=(Vector(t)-Vector(p)).to_track_quat('-Z','Y').to_euler()
if mode=='og':
    M['printed']=printed(texture); floor('#85CED1',False)
    bg.inputs[0].default_value=lin('#D9F1F1'); bg.inputs[1].default_value=.62
    cam.lens=58; look((-.85,-6.7,12.3),(-.85,.02,0))
    cam.dof.use_dof=True; cam.dof.focus_distance=(Vector((1.5,-.3,.5))-co.location).length; cam.dof.aperture_fstop=5.6
    note('seafoam',(.55,.62,.03),(0,0,D(17)),2.7,2.7,(.02,0,.03,.30),1)
    note('aqua',(2.55,.72,.12),(0,0,D(-19)),2.6,2.6,(0,.02,.34,.02),2)
    note('orange',(2.62,-.62,.21),(0,0,D(9)),2.7,2.7,(0,.38,.02,0),3)
    note('coral',(.52,-.55,.30),(0,0,D(-11)),2.7,2.7,(.36,0,0,.02),4)
    note('printed',(1.55,0,.46),(0,0,D(-3)),3.0,3.0,(.16,.40,.10,.05),5)
    area((-5,4.5,8),(1.4,0,0),3.4,640,(1,.96,.89)); area((8,-5,6),(1,0,0),7,110,(.86,.96,1))
elif mode=='icon':
    M['printed']=printed(texture); floor('#85CED1',False)
    bg.inputs[0].default_value=lin('#FFFFFF'); bg.inputs[1].default_value=.7
    cam.type='ORTHO'; cam.ortho_scale=4.1; look((0,-1.2,10),(0,0,.1))
    note('coral',(-.12,-.10,.05),(0,0,D(-13)),2.95,2.95,(.05,.05,.05,.05),4)
    note('printed',(.05,.05,.24),(0,0,D(4)),2.95,2.95,(.05,.42,.05,.05),5,.004)
    area((-5,4,8),(0,0,0),3,430,(1,.97,.92)); area((6,-4,6),(0,0,0),7,80,(.88,.96,1))
import os; sc.render.filepath=os.path.abspath(out); bpy.ops.render.render(write_still=True)
