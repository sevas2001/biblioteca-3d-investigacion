"""
Modela en Blender las piezas propias de la biblioteca y las exporta a glTF
binario (.glb) para three.js.

Uso (sin abrir la ventana de Blender):
    blender --background --python scripts/blender/modelar.py -- public/modelos/taller

Cada pieza es un único objeto con varios materiales. El NOMBRE del material
es lo que usa la aplicación para vestirlo (madera, marmol, bronce, papiro…),
y las UV van en metros, igual que en el resto del edificio.
Medidas en metros; en Blender Z es arriba y el frente mira a -Y.
"""
import math
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

DESTINO = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "."
# Opcional: un segundo argumento con una carpeta donde dejar una imagen de cada pieza.
_extra = sys.argv[sys.argv.index("--") + 2 :] if "--" in sys.argv else []
VISTA = _extra[0] if _extra else ""
VISTA_ALTURA = float(_extra[1]) if len(_extra) > 1 else 0.7
random.seed(7)

COLORES = {
    "madera": (0.30, 0.17, 0.08),
    "maderaOscura": (0.14, 0.08, 0.04),
    "marmol": (0.80, 0.76, 0.68),
    "bronce": (0.42, 0.28, 0.08),
    "papiro": (0.78, 0.68, 0.46),
    "tinta": (0.25, 0.07, 0.05),
    "palma": (0.74, 0.68, 0.55),
}


def limpiar():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(nombre):
    m = bpy.data.materials.get(nombre)
    if m:
        return m
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    r, g, b = COLORES[nombre]
    bsdf.inputs["Base Color"].default_value = (r, g, b, 1)
    bsdf.inputs["Roughness"].default_value = 0.45 if nombre == "bronce" else 0.85
    bsdf.inputs["Metallic"].default_value = 1.0 if nombre == "bronce" else 0.0
    return m


def objeto(nombre, bm, mat, suave=False, angulo=0.6):
    """Crea un objeto a partir de un bmesh: UV en metros, material y sombreado."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for l in f.loops:
            p = l.vert.co
            if az >= ax and az >= ay:
                l[uv].uv = (p.x, p.y)
            elif ax >= ay:
                l[uv].uv = (p.y, p.z)
            else:
                l[uv].uv = (p.x, p.z)
        f.smooth = suave
    if suave:
        for e in bm.edges:
            if len(e.link_faces) == 2 and e.calc_face_angle() > angulo:
                e.smooth = False
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(material(mat))
    ob = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def caja(nombre, mn, mx, mat, bisel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    sx, sy, sz = (mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2])
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.translate(bm, vec=((mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2), verts=bm.verts)
    if bisel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bisel, segments=2, profile=0.5, affect="EDGES")
    return objeto(nombre, bm, mat, suave=bisel > 0)


def torno(nombre, perfil, mat, pasos=32):
    """Sólido de revolución alrededor de Z a partir de un perfil [(radio, z), ...]."""
    bm = bmesh.new()
    vs = [bm.verts.new((r, 0, z)) for r, z in perfil]
    es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=pasos, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    return objeto(nombre, bm, mat, suave=True, angulo=0.9)


def cilindro(nombre, a, b, radio, mat, lados=12, radio2=None):
    """Cilindro (o cono truncado) entre dos puntos."""
    a, b = Vector(a), Vector(b)
    d = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=lados, radius1=radio, radius2=radio if radio2 is None else radio2, depth=d.length)
    giro = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=Matrix.Translation((a + b) / 2) @ giro, verts=bm.verts)
    return objeto(nombre, bm, mat, suave=True, angulo=0.9)


def esfera(nombre, centro, radio, mat, escala=(1, 1, 1), seg=16):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2, radius=radio)
    bmesh.ops.scale(bm, vec=escala, verts=bm.verts)
    bmesh.ops.translate(bm, vec=centro, verts=bm.verts)
    return objeto(nombre, bm, mat, suave=True, angulo=2)


def aro(nombre, radio, grosor, mat, matriz=Matrix.Identity(4), seg=64, ancho=None):
    """Aro de sección rectangular (como los de una esfera armilar), en el plano XY."""
    ancho = ancho or grosor * 2.2
    bm = bmesh.new()
    seccion = [(radio - grosor / 2, -ancho / 2), (radio + grosor / 2, -ancho / 2), (radio + grosor / 2, ancho / 2), (radio - grosor / 2, ancho / 2)]
    vs = [bm.verts.new((r, 0, z)) for r, z in seccion]
    es = [bm.edges.new((vs[i], vs[(i + 1) % 4])) for i in range(4)]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=seg, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.transform(bm, matrix=matriz, verts=bm.verts)
    return objeto(nombre, bm, mat, suave=True, angulo=0.8)


def exportar(nombre):
    """Une todo en un objeto y lo guarda como .glb (Y arriba, como en three.js)."""
    obs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    # Los modificadores (grosor, subdivisión) se aplican antes de unir: al unir se pierden.
    grafo = bpy.context.evaluated_depsgraph_get()
    for o in obs:
        if o.modifiers:
            o.data = bpy.data.meshes.new_from_object(o.evaluated_get(grafo))
            o.modifiers.clear()
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = nombre
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    bpy.ops.export_scene.gltf(filepath=f"{DESTINO}/{nombre}.glb", export_format="GLB", export_apply=True, export_yup=True, export_texcoords=True, export_normals=True, export_materials="EXPORT")
    print(f"MODELO {nombre}: {tris} triangulos, {len(ob.data.materials)} materiales")
    if VISTA:
        vista_previa(nombre, ob)


def vista_previa(nombre, ob):
    """Imagen rápida (motor Workbench) para revisar la forma sin abrir Blender."""
    esc = bpy.context.scene
    esc.render.engine = "BLENDER_WORKBENCH"
    esc.display.shading.light = "STUDIO"
    esc.display.shading.color_type = "MATERIAL"
    esc.display.shading.show_cavity = True
    esc.render.resolution_x = esc.render.resolution_y = 700
    esquinas = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    centro = sum(esquinas, Vector()) / 8
    radio = max((e - centro).length for e in esquinas)
    cam = bpy.data.objects.new("camara", bpy.data.cameras.new("camara"))
    esc.collection.objects.link(cam)
    cam.location = centro + Vector((0.9, -1.9, VISTA_ALTURA)).normalized() * radio * 2.6
    cam.rotation_euler = (centro - cam.location).to_track_quat("-Z", "Y").to_euler()
    esc.camera = cam
    esc.render.filepath = f"{VISTA}/{nombre}.png"
    bpy.ops.render.render(write_still=True)


# ---------------------------------------------------------------------------
def rollo(nombre, x, y0, z, radio, largo):
    """Un rollo de papiro tumbado a lo largo de Y, con su varilla (umbilicus) y, a veces, etiqueta."""
    cilindro(nombre, (x, y0, z), (x, y0 + largo, z), radio, "papiro", lados=10)
    # Varilla de madera que asoma por delante, con pomo.
    cilindro(nombre + "v", (x, y0 - 0.025, z), (x, y0, z), radio * 0.22, "maderaOscura", lados=6)
    esfera(nombre + "p", (x, y0 - 0.03, z), radio * 0.3, "maderaOscura", seg=8)
    if random.random() < 0.3:
        # Etiqueta colgante (sillybos) con el título.
        caja(nombre + "e", (x + radio * 0.5, y0 - 0.006, z - radio - 0.06), (x + radio * 0.5 + 0.022, y0 - 0.004, z - radio * 0.2), "tinta")


def armario_rollos():
    """Armario de nichos (armarium) lleno de rollos: 2,2 m de ancho, 2,3 de alto, 0,46 de fondo."""
    limpiar()
    W, H, D = 2.2, 2.3, 0.46
    g = 0.045
    zocalo = 0.16
    caja("zocalo", (-W / 2 - 0.03, -D / 2 - 0.02, 0), (W / 2 + 0.03, D / 2, zocalo), "maderaOscura", 0.012)
    caja("trasera", (-W / 2, D / 2 - 0.02, zocalo), (W / 2, D / 2, H), "maderaOscura")
    caja("izq", (-W / 2, -D / 2, zocalo), (-W / 2 + g, D / 2, H), "madera", 0.006)
    caja("der", (W / 2 - g, -D / 2, zocalo), (W / 2, D / 2, H), "madera", 0.006)
    # Cornisa escalonada con moldura.
    caja("cornisa1", (-W / 2 - 0.04, -D / 2 - 0.04, H), (W / 2 + 0.04, D / 2, H + 0.05), "madera", 0.01)
    caja("cornisa2", (-W / 2 - 0.08, -D / 2 - 0.08, H + 0.05), (W / 2 + 0.08, D / 2, H + 0.11), "maderaOscura", 0.02)
    cols, filas = 6, 5
    cw = (W - 2 * g) / cols
    ch = (H - zocalo) / filas
    for j in range(filas + 1):
        z = zocalo + j * ch
        caja(f"balda{j}", (-W / 2 + g, -D / 2 + 0.01, z - 0.016 if j else z), (W / 2 - g, D / 2 - 0.02, z + 0.016 if j < filas else z), "madera", 0.004 if 0 < j < filas else 0)
    for i in range(1, cols):
        x = -W / 2 + g + i * cw
        caja(f"montante{i}", (x - 0.014, -D / 2 + 0.01, zocalo), (x + 0.014, D / 2 - 0.02, H), "madera", 0.004)
    # Rollos apilados en cada nicho, en pirámide.
    n = 0
    for j in range(filas):
        for i in range(cols):
            x0 = -W / 2 + g + i * cw + 0.02
            z0 = zocalo + j * ch + 0.018
            if random.random() < 0.08:
                continue
            r = (cw - 0.045) / 6
            fila_base = 3
            llenos = random.choice([3, 5, 5, 6, 6])
            k = 0
            for nivel in range(3):
                for c in range(fila_base - nivel):
                    if k >= llenos:
                        break
                    rr = r * random.uniform(0.82, 1.0)
                    x = x0 + r + c * 2 * r + nivel * r + random.uniform(-0.004, 0.004)
                    z = z0 + rr + nivel * r * 1.74
                    rollo(f"r{n}", x, -D / 2 + random.uniform(0.03, 0.07), z, rr, random.uniform(0.3, 0.36))
                    n += 1
                    k += 1
    exportar("armario_rollos")


def esfera_armilar():
    """Esfera armilar de bronce sobre un pie torneado de madera: 1,75 m de alto."""
    limpiar()
    # Pie: base ancha, fuste con anillos y copa.
    torno("pie", [(0, 0), (0.3, 0), (0.31, 0.03), (0.26, 0.06), (0.2, 0.075), (0.1, 0.12), (0.06, 0.2), (0.075, 0.26), (0.05, 0.3), (0.042, 0.55), (0.07, 0.6), (0.045, 0.64), (0.04, 0.8), (0.085, 0.86), (0.05, 0.9), (0.0, 0.9)], "maderaOscura")
    for k in range(3):
        a = k * math.tau / 3
        esfera(f"pata{k}", (math.cos(a) * 0.25, math.sin(a) * 0.25, 0.0), 0.05, "bronce", escala=(1, 1, 0.5), seg=10)
    R = 0.4
    C = Vector((0, 0, 1.33))
    T = Matrix.Translation(C)
    # Horquilla que sujeta el meridiano.
    cilindro("vastago", (0, 0, 0.88), (0, 0, C.z - R - 0.02), 0.022, "bronce", lados=10)
    inclinacion = Matrix.Rotation(math.radians(31), 4, "X")  # latitud de Alejandría
    # Meridiano fijo y horizonte.
    aro("meridiano", R + 0.03, 0.014, "bronce", T @ Matrix.Rotation(math.pi / 2, 4, "Y"), ancho=0.036)
    aro("horizonte", R + 0.03, 0.05, "bronce", T, ancho=0.012)
    # Esfera móvil, inclinada según la latitud: ecuador, trópicos, círculos polares, coluros y eclíptica.
    M = T @ inclinacion
    aro("ecuador", R, 0.012, "bronce", M, ancho=0.03)
    for lat in (23.4, -23.4, 66.6, -66.6):
        z = R * math.sin(math.radians(lat))
        aro(f"paralelo{lat}", R * math.cos(math.radians(lat)), 0.01, "bronce", M @ Matrix.Translation((0, 0, z)), ancho=0.018, seg=48)
    aro("coluro1", R, 0.01, "bronce", M @ Matrix.Rotation(math.pi / 2, 4, "X"), ancho=0.024)
    aro("coluro2", R, 0.01, "bronce", M @ Matrix.Rotation(math.pi / 2, 4, "Y"), ancho=0.024)
    aro("ecliptica", R - 0.004, 0.012, "bronce", M @ Matrix.Rotation(math.radians(23.4), 4, "Y"), ancho=0.05)
    # Eje del mundo y la Tierra en el centro.
    eje_a = M @ Vector((0, 0, -R - 0.06))
    eje_b = M @ Vector((0, 0, R + 0.06))
    cilindro("eje", eje_a, eje_b, 0.006, "bronce", lados=6)
    esfera("tierra", C, 0.06, "marmol", seg=16)
    for p in (eje_a, eje_b):
        esfera("pomo", p, 0.018, "bronce", seg=8)
    exportar("esfera_armilar")


def atril():
    """Atril de lectura con un rollo abierto: 1,3 m de alto."""
    limpiar()
    torno("pie", [(0, 0), (0.24, 0), (0.25, 0.03), (0.2, 0.06), (0.09, 0.1), (0.055, 0.2), (0.075, 0.27), (0.05, 0.33), (0.045, 0.75), (0.08, 0.82), (0.05, 0.87), (0.06, 1.0), (0.0, 1.0)], "maderaOscura")
    # Tablero inclinado hacia el lector (el frente es -Y).
    inc = Matrix.Translation((0, 0, 1.08)) @ Matrix.Rotation(math.radians(32), 4, "X")
    piezas = []
    piezas.append(caja("tablero", (-0.36, -0.26, -0.018), (0.36, 0.26, 0.018), "madera", 0.006))
    piezas.append(caja("listón", (-0.36, -0.27, 0.018), (0.36, -0.245, 0.05), "maderaOscura", 0.004))
    piezas.append(caja("soporte", (-0.05, -0.02, -0.12), (0.05, 0.14, -0.018), "maderaOscura", 0.006))
    # Rollo abierto: hoja combada y dos cilindros enrollados a los lados.
    bm = bmesh.new()
    nx = 14
    filas = []
    for i in range(nx + 1):
        u = i / nx
        x = -0.24 + 0.48 * u
        z = 0.02 + 0.012 * math.sin(u * math.pi) + 0.004 * math.sin(u * math.pi * 3)
        filas.append((bm.verts.new((x, -0.22, z)), bm.verts.new((x, 0.2, z))))
    for i in range(nx):
        bm.faces.new((filas[i][0], filas[i + 1][0], filas[i + 1][1], filas[i][1]))
    piezas.append(objeto("hoja", bm, "papiro", suave=True, angulo=2))
    for lado in (-1, 1):
        piezas.append(cilindro("enrollado", (lado * 0.27, -0.225, 0.045), (lado * 0.27, 0.205, 0.045), 0.03, "papiro", lados=12))
        piezas.append(cilindro("varilla", (lado * 0.27, -0.26, 0.045), (lado * 0.27, 0.24, 0.045), 0.008, "maderaOscura", lados=6))
        for y in (-0.265, 0.245):
            piezas.append(esfera("pomo", (lado * 0.27, y, 0.045), 0.014, "bronce", seg=8))
    # Renglones de escritura.
    for k in range(9):
        y = 0.16 - k * 0.04
        for col in (-0.115, 0.115):
            piezas.append(caja("renglon", (col - 0.09, y, 0.034), (col + 0.09 - random.uniform(0, 0.05), y + 0.012, 0.0345), "tinta"))
    for ob in piezas:
        ob.matrix_world = inc @ ob.matrix_world
    exportar("atril")


def escalera():
    """Escalera de mano apoyada: 3,2 m de largo, inclinada hacia +Y (la pared)."""
    limpiar()
    L, ancho = 3.2, 0.5
    inc = Matrix.Rotation(math.radians(-14), 4, "X")
    piezas = []
    for lado in (-1, 1):
        piezas.append(caja("larguero", (lado * ancho / 2 - 0.022, -0.035, 0), (lado * ancho / 2 + 0.022, 0.035, L), "madera", 0.006))
        # Gancho de bronce arriba y taco abajo.
        piezas.append(caja("gancho", (lado * ancho / 2 - 0.012, 0.0, L - 0.02), (lado * ancho / 2 + 0.012, 0.16, L + 0.012), "bronce", 0.004))
        piezas.append(caja("taco", (lado * ancho / 2 - 0.03, -0.045, 0), (lado * ancho / 2 + 0.03, 0.045, 0.05), "maderaOscura", 0.006))
    n = 10
    for i in range(n):
        z = 0.28 + i * (L - 0.5) / (n - 1)
        piezas.append(cilindro("peldano", (-ancho / 2, 0, z), (ancho / 2, 0, z), 0.019, "maderaOscura", lados=8))
    for ob in piezas:
        ob.matrix_world = inc @ ob.matrix_world
    exportar("escalera")


def capitel():
    """
    Capitel de palma para las columnas gigantes (fuste de radio ~0,83 arriba):
    campana, dos coronas de hojas que se abren y ábaco. 2,35 m de alto.
    """
    limpiar()
    H = 2.35
    r0 = 0.84
    # Collarino de cinco anillos (las ataduras del haz de palmas).
    for k in range(5):
        z = 0.02 + k * 0.075
        torno(f"anillo{k}", [(r0 - 0.02, z), (r0 + 0.045, z + 0.012), (r0 + 0.055, z + 0.035), (r0 + 0.045, z + 0.058), (r0 - 0.02, z + 0.07)], "palma", pasos=40)
    # Campana interior.
    torno("campana", [(r0, 0), (r0, 0.4), (r0 + 0.1, 0.9), (r0 + 0.32, 1.5), (r0 + 0.62, 1.95), (r0 + 0.8, 2.12), (0, 2.12)], "palma", pasos=40)

    def hoja(nombre, angulo, largo, abre, ancho, z_base):
        """Hoja de palma: nace pegada a la campana, sube y se curva hacia fuera; con nervio central."""
        bm = bmesh.new()
        n = 12
        filas = []
        for i in range(n + 1):
            t = i / n
            z = z_base + largo * (t - 0.12 * t * t * t)
            r = r0 + 0.03 + abre * (t ** 2.4) + 0.05 * t
            w = ancho * math.sin(math.pi * (0.12 + 0.88 * t) ** 0.8) * (1 - 0.55 * t ** 3)
            # Sección en V suave: los bordes se retrasan respecto al nervio.
            filas.append([bm.verts.new((-w, r - 0.035 * (1 - t), z)), bm.verts.new((0, r + 0.03, z)), bm.verts.new((w, r - 0.035 * (1 - t), z))])
        for i in range(n):
            for k in range(2):
                bm.faces.new((filas[i][k], filas[i][k + 1], filas[i + 1][k + 1], filas[i + 1][k]))
        bmesh.ops.transform(bm, matrix=Matrix.Rotation(angulo, 4, "Z"), verts=bm.verts)
        ob = objeto(nombre, bm, "palma", suave=True, angulo=1.2)
        m = ob.modifiers.new("grosor", "SOLIDIFY")
        m.thickness = 0.03
        m.offset = -1
        return ob

    N = 12
    for i in range(N):
        hoja(f"hojaA{i}", i * math.tau / N, 1.74, 0.86, 0.4, 0.38)
        hoja(f"hojaB{i}", (i + 0.5) * math.tau / N, 1.3, 0.6, 0.33, 0.38)
    # Ábaco con moldura.
    caja("abaco1", (-1.45, -1.45, 2.12), (1.45, 1.45, 2.22), "palma", 0.02)
    caja("abaco2", (-1.6, -1.6, 2.22), (1.6, 1.6, H), "palma", 0.03)
    exportar("capitel")


for pieza in (armario_rollos, esfera_armilar, atril, escalera, capitel):
    pieza()
print("HECHO")
