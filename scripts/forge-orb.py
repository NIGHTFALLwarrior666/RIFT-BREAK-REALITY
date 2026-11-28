"""Build the fractured shell as a Blender-readable, quantized binary glTF.

Adjacent Voronoi cells share their distorted fracture curves. Each cell has a
cast outer face, bevel and dark inner wall. Runtime animation uses the
per-vertex cell centroid to move whole fragments in a single draw call.
"""
import itertools
import json
import math
import pathlib
import random
import struct

import numpy as np


def unit(v):
    return v / np.linalg.norm(v)


rng = random.Random(7071)
seeds = []
count = 124
for i in range(count):
    z = 1 - 2 * (i + 0.5) / count
    theta = i * math.pi * (3 - math.sqrt(5))
    ring = math.sqrt(1 - z*z)
    p = np.array([ring*math.cos(theta), z, ring*math.sin(theta)])
    seeds.append(unit(p + np.array([rng.uniform(-0.092, 0.092) for _ in p])))
# Impact zones contain tiny splinters surrounded by intact broad plates.
# Their density contrast breaks up the regularity of a uniform sphere tessellation.
anchors = [unit(np.array(p)) for p in [(1,.44,.66),(-.55,-.78,.59),(-.8,.51,-.59),(.45,-.22,-.91)]]
for i in range(88):
    anchor = anchors[i % len(anchors)]
    seeds.append(unit(anchor + np.array([rng.uniform(-.40,.40) for _ in anchor])))
sites = np.array(seeds)
positions, normals, plate_data, surface_data, indices = [], [], [], [], []


def deform(d):
    x, y, z = d
    ripple = lambda a,b,c: math.sin(a*9+b*5)*math.cos(c*10-a*2)*0.033 + math.sin(b*36-c*16)*math.cos(a*31)*0.008
    w = unit(d + np.array([ripple(x,y,z),ripple(y,z,x),ripple(z,x,y)]))
    r = 0.913 + math.sin(4*x-1.6*y)*math.cos(3.8*z+3*y)*0.035
    r += math.sin(x*14+y*9)*math.cos(12*z-6*y)*0.012 + math.sin(47*y-9*z)*math.sin(35*x+16*z)*0.002
    return w, r


def vertex(d, edge, wall, inset=0):
    w, r = deform(d)
    idx = len(positions)
    positions.append(w*(r+lift-inset))
    normals.append(w.copy())
    plate_data.append([*center, seed])
    surface_data.append([min(1, max(0, edge)),wall])
    return idx


for cell, center in enumerate(sites):
    seed = rng.random()
    lift = rng.uniform(-0.009, 0.012)
    # Several dislodged plates lift silhouette edges before the main fracture.
    if center[0] > 0.45 and center[1] > 0.04 and abs(center[2]) < .55:
        lift += .036*seed
    neighbors = np.argsort(-(sites@center))[1:23]
    corners = []
    for a, b in itertools.combinations(neighbors, 2):
        p = unit(np.cross(center-sites[a], center-sites[b]))
        if p@center < 0:
            p = -p
        if (sites@p).max() < center@p + 1e-7:
            corners.append(p)
    tangent = unit(np.cross(center, [0,1,0]))
    bitangent = np.cross(center,tangent)
    corners.sort(key=lambda p: math.atan2(p@bitangent,p@tangent))
    # Uneven gaps preserve broad bright channels and hairline cracks together.
    shrink = .016 + .067*seed**3
    if cell % 17 == 0:
        shrink += .075
    def contracted(p):
        return unit(p*(1-shrink)+center*shrink)
    slices = 5
    for i, a in enumerate(corners):
        b = corners[(i+1)%len(corners)]
        rows = []
        for j in range(slices+1):
            row = []
            for k in range(j+1):
                p = unit((slices-j)*center+(j-k)*a+k*b)
                row.append(vertex(contracted(p), (1-j/slices)*2.6,0))
            rows.append(row)
            if j > 0:
                for k in range(j):
                    indices.extend([rows[j-1][k],row[k],row[k+1]])
                    if k+1 < j:
                        indices.extend([rows[j-1][k],row[k+1],rows[j-1][k+1]])
        bevel, inner = [], []
        for k in range(slices+1):
            p = contracted(unit((slices-k)*a + k*b))
            bevel.append(vertex(unit(1.018*p-.018*center), 0,.4,.009))
            inner.append(vertex(p,0,1,.12))
            if k > 0:
                for outer, inside in [(rows[-1],bevel),(bevel,inner)]:
                    indices.extend([outer[k-1],inside[k-1],inside[k],outer[k-1],inside[k],outer[k]])

# Blend geometric relief and smooth radial normals. Individual bevels stay crisp.
xyz = np.array(positions)
tri = np.array(indices).reshape((-1,3))
face = np.cross(xyz[tri[:,1]]-xyz[tri[:,0]],xyz[tri[:,2]]-xyz[tri[:,0]])
smooth = np.zeros_like(xyz)
for k in range(3):
    np.add.at(smooth,tri[:,k],face)
smooth /= np.maximum(np.linalg.norm(smooth,axis=1)[:,None],1e-8)
weight = np.where(np.array(surface_data)[:,1,None] > 0, .95, .7)
normal = np.array(normals)*(1-weight)+smooth*weight
normal /= np.maximum(np.linalg.norm(normal,axis=1)[:,None],1e-8)
binary = bytearray()
views, accessors = [], []


def access(arr, component, kind, target, normalized=False, bounds=False):
    arr = np.ascontiguousarray(arr)
    binary.extend(bytes((-len(binary))%4))
    view = dict(buffer=0,byteOffset=len(binary),byteLength=arr.nbytes,target=target)
    views.append(view)
    binary.extend(arr.tobytes())
    item = dict(bufferView=len(views)-1,componentType=component,count=len(arr),type=kind)
    if normalized:
        item['normalized'] = True
    if bounds:
        item.update(min=arr.min(axis=0).astype(float).tolist(),max=arr.max(axis=0).astype(float).tolist())
    accessors.append(item)
    return len(accessors)-1


# glTF vertex element strides must be a multiple of four, including VEC3.
def padded_vec3(arr, dtype, component, factor, bounds=False):
    packed = (np.clip(arr,-1,1)*factor).round().astype(dtype)
    padded = np.pad(packed,((0,0),(0,1)))
    idx = access(padded,component,'VEC3',34962,True)
    views[-1]['byteStride'] = padded.dtype.itemsize*4
    if bounds:
        accessors[idx].update(min=packed.min(axis=0).tolist(),max=packed.max(axis=0).tolist())
    return idx


attrs = {
    'POSITION':padded_vec3(xyz,'<i2',5122,32767,True),
    'NORMAL':padded_vec3(normal,'i1',5120,127),
    '_PLATE':access((np.array(plate_data)*32767).round().astype('<i2'),5122,'VEC4',34962,True),
    '_DETAIL':access(np.pad((np.array(surface_data)*255).round().astype('u1'),((0,0),(0,2))),5121,'VEC4',34962,True),
}
element = access(np.array(indices,dtype='<u2'),5123,'SCALAR',34963)
doc = {
    'asset':{'version':'2.0','generator':'RIFT spherical fracture forge'},
    'extensionsUsed':['KHR_mesh_quantization'],'extensionsRequired':['KHR_mesh_quantization'],
    'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'name':'Void Artifact','mesh':0}],
    'meshes':[{'primitives':[{'attributes':attrs,'indices':element,'material':0}]}],
    'materials':[{'name':'Fractured graphite','pbrMetallicRoughness':{'baseColorFactor':[.19,.2,.24,1],'metallicFactor':.92,'roughnessFactor':.3}}],
    'buffers':[{'byteLength':len(binary)}],'bufferViews':views,'accessors':accessors,
}
header = json.dumps(doc,separators=(',',':')).encode()
header += b' '*((-len(header))%4)
binary.extend(bytes((-len(binary))%4))
out = struct.pack('<4sII',b'glTF',2,28+len(header)+len(binary))+struct.pack('<I4s',len(header),b'JSON')+header+struct.pack('<I4s',len(binary),b'BIN\0')+binary
path = pathlib.Path(__file__).resolve().parents[1]/'assets/void-artifact.glb'
path.parent.mkdir(parents=True, exist_ok=True)
path.write_bytes(out)
print(f'{path.name}: {len(tri):,} triangles, {len(out):,} bytes, {len(sites)} plates')
