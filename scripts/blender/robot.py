"""
Robot bibliotecario pilotado por un gato: diseño en Blender.

El gato (un british gris, de cara redonda y patas blancas) va sentado en una
cabina con cúpula de cristal y mueve dos palancas. El robot es de latón y
madera, con ruedas, un plumero en una mano y una pinza con un libro en la otra.

Uso (sin abrir la ventana de Blender):
    blender --background --python scripts/blender/robot.py -- <carpeta de salida> [vistas]

Deja robot_gato.glb y, si se pide "vistas", unas imágenes del diseño.
Medidas en metros; en Blender Z es arriba y el frente mira a -Y.
Las piezas que luego se animarán van en objetos aparte, con nombre.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

ARGS = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else ["."]
DESTINO = os.path.abspath(ARGS[0])
VISTAS = len(ARGS) > 1

bpy.ops.wm.read_factory_settings(use_empty=True)

# ---------------------------------------------------------------------------
# Materiales
# ---------------------------------------------------------------------------


def material(nombre, color, metal=0.0, rugosidad=0.5, alfa=1.0, emision=None):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rugosidad
    b.inputs["Alpha"].default_value = alfa
    if emision:
        b.inputs["Emission Color"].default_value = (*emision, 1)
        b.inputs["Emission Strength"].default_value = 3
    if alfa < 1:
        m.surface_render_method = "BLENDED"
    return m


M = {
    "laton": material("laton", (0.72, 0.5, 0.2), 1.0, 0.32),
    "bronce": material("bronce", (0.33, 0.2, 0.09), 1.0, 0.45),
    "hierro": material("hierro", (0.07, 0.07, 0.08), 0.9, 0.5),
    "madera": material("madera", (0.3, 0.15, 0.06), 0.0, 0.55),
    "cuero": material("cuero", (0.38, 0.06, 0.05), 0.0, 0.6),
    "cristal": material("cristal", (0.8, 0.95, 1.0), 0.0, 0.03, 0.07),
    "marfil": material("marfil", (0.86, 0.8, 0.66), 0.0, 0.5),
    "luz": material("luz", (1.0, 0.75, 0.3), 0.0, 0.3, 1.0, (1.0, 0.6, 0.2)),
    "pluma": material("pluma", (0.75, 0.55, 0.25), 0.0, 0.9),
    "libro": material("libro", (0.1, 0.25, 0.4), 0.0, 0.6),
    "gato": material("gato", (0.33, 0.35, 0.39), 0.0, 0.85),
    "gatoClaro": material("gatoClaro", (0.47, 0.49, 0.52), 0.0, 0.85),
    "gatoBlanco": material("gatoBlanco", (0.92, 0.91, 0.88), 0.0, 0.85),
    "ojo": material("ojo", (0.85, 0.48, 0.08), 0.0, 0.15),
    "negro": material("negro", (0.01, 0.01, 0.01), 0.0, 0.2),
    "nariz": material("nariz", (0.25, 0.22, 0.25), 0.0, 0.5),
    "rojo": material("rojo", (0.7, 0.05, 0.04), 0.0, 0.3),
}

# ---------------------------------------------------------------------------
# Piezas básicas
# ---------------------------------------------------------------------------


def _acabar(nombre, mat, suave=True, padre=None):
    ob = bpy.context.active_object
    ob.name = nombre
    ob.data.materials.append(M[mat])
    if suave:
        bpy.ops.object.shade_smooth()
    if padre:
        ob.parent = padre
        ob.matrix_parent_inverse = padre.matrix_world.inverted()
    return ob


def esfera(nombre, pos, escala, mat, padre=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, location=pos, rotation=rot)
    ob = bpy.context.active_object
    ob.scale = escala if isinstance(escala, tuple) else (escala, escala, escala)
    return _acabar(nombre, mat, True, padre)


def cilindro(nombre, pos, radio, alto, mat, padre=None, rot=(0, 0, 0), lados=32, radio2=None):
    if radio2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=lados, radius=radio, depth=alto, location=pos, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=lados, radius1=radio, radius2=radio2, depth=alto, location=pos, rotation=rot)
    ob = _acabar(nombre, mat, True, padre)
    m = ob.modifiers.new("canto", "EDGE_SPLIT")
    m.split_angle = math.radians(40)
    return ob


def caja(nombre, pos, tamano, mat, padre=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos, rotation=rot)
    ob = bpy.context.active_object
    ob.scale = tamano
    ob = _acabar(nombre, mat, False, padre)
    b = ob.modifiers.new("bisel", "BEVEL")
    b.width = 0.006
    b.segments = 2
    return ob


def toro(nombre, pos, radio, grosor, mat, padre=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=radio, minor_radius=grosor, major_segments=40, minor_segments=10, location=pos, rotation=rot)
    return _acabar(nombre, mat, True, padre)


def vacio(nombre, pos, padre=None):
    bpy.ops.object.empty_add(type="PLAIN_AXES", location=pos)
    ob = bpy.context.active_object
    ob.name = nombre
    if padre:
        ob.parent = padre
        ob.matrix_parent_inverse = padre.matrix_world.inverted()
    return ob


def media_esfera(nombre, pos, radio, mat, arriba=True, padre=None, grosor=0.0):
    """Media esfera hueca (cúpula o cuenco)."""
    import bmesh

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=20, radius=radio)
    fuera = [v for v in bm.verts if (v.co.z < -1e-5 if arriba else v.co.z > 1e-5)]
    bmesh.ops.delete(bm, geom=fuera, context="VERTS")
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(nombre, me)
    bpy.context.collection.objects.link(ob)
    ob.location = pos
    me.materials.append(M[mat])
    for p in me.polygons:
        p.use_smooth = True
    if grosor:
        s = ob.modifiers.new("grosor", "SOLIDIFY")
        s.thickness = grosor
    if padre:
        ob.parent = padre
        ob.matrix_parent_inverse = padre.matrix_world.inverted()
    return ob


# ---------------------------------------------------------------------------
# El robot
# ---------------------------------------------------------------------------

raiz = vacio("robot", (0, 0, 0))

# Carro: faldón de latón y ruedas de carreta.
cilindro("faldon", (0, 0, 0.24), 0.44, 0.2, "bronce", raiz, radio2=0.4)
toro("faldon_aro", (0, 0, 0.15), 0.44, 0.022, "laton", raiz)
for lado in (-1, 1):
    rueda = vacio(f"rueda_{'izq' if lado < 0 else 'der'}", (lado * 0.43, 0, 0.19), raiz)
    toro("llanta", (lado * 0.43, 0, 0.19), 0.165, 0.028, "hierro", rueda, rot=(0, math.pi / 2, 0))
    cilindro("cubo", (lado * 0.43, 0, 0.19), 0.045, 0.09, "laton", rueda, rot=(0, math.pi / 2, 0))
    for k in range(6):
        a = k * math.pi / 3
        cilindro("radio", (lado * 0.43, math.cos(a) * 0.08, 0.19 + math.sin(a) * 0.08), 0.011, 0.16, "madera", rueda, rot=(a + math.pi / 2, 0, 0), lados=8)
esfera("rueda_loca", (0, 0.3, 0.07), 0.07, "hierro", raiz)
esfera("rueda_loca2", (0, -0.3, 0.07), 0.07, "hierro", raiz)

# Cuerpo: un tonel de latón con duelas de madera y aros.
cuerpo = vacio("cuerpo", (0, 0, 0.34), raiz)
esfera("tonel", (0, 0, 0.82), (0.4, 0.37, 0.52), "laton", cuerpo)
for z, r in ((0.5, 0.345), (0.82, 0.402), (1.14, 0.345)):
    toro("aro", (0, 0, z), r, 0.02, "bronce", cuerpo)
for k in range(12):
    a = k * math.tau / 12
    esfera("remache", (math.sin(a) * 0.405, math.cos(a) * 0.375, 0.82), 0.014, "bronce", cuerpo)
# Farol del pecho y manómetro.
cilindro("farol_marco", (0, -0.355, 0.98), 0.085, 0.05, "bronce", cuerpo, rot=(math.pi / 2, 0, 0))
cilindro("farol", (0, -0.375, 0.98), 0.068, 0.03, "luz", cuerpo, rot=(math.pi / 2, 0, 0))
cilindro("manometro", (0.16, -0.33, 0.74), 0.05, 0.03, "marfil", cuerpo, rot=(math.pi / 2 - 0.1, 0, 0.4))
caja("aguja", (0.165, -0.348, 0.75), (0.006, 0.004, 0.04), "rojo", cuerpo, rot=(-0.1, 0.6, 0.4))
caja("rejilla", (-0.15, -0.335, 0.72), (0.12, 0.02, 0.1), "hierro", cuerpo, rot=(-0.12, 0, -0.38))
# Puertecita de madera con pomo.
caja("puerta", (0, -0.385, 0.62), (0.16, 0.02, 0.18), "madera", cuerpo, rot=(0.22, 0, 0))
esfera("pomo", (0.05, -0.41, 0.63), 0.014, "laton", cuerpo)
# Chimenea y llave de cuerda en la espalda.
cilindro("chimenea", (-0.2, 0.3, 1.32), 0.04, 0.5, "bronce", cuerpo, rot=(-0.2, 0, 0))
cilindro("chimenea_boca", (-0.2, 0.35, 1.57), 0.055, 0.06, "hierro", cuerpo, rot=(-0.2, 0, 0))
llave = vacio("llave", (0.08, 0.37, 0.85), cuerpo)
cilindro("llave_eje", (0.08, 0.43, 0.85), 0.015, 0.14, "hierro", llave, rot=(math.pi / 2, 0, 0))
for lado in (-1, 1):
    toro("llave_ala", (0.08 + lado * 0.06, 0.5, 0.85), 0.05, 0.012, "laton", llave, rot=(math.pi / 2, 0, 0))

# Hombros y cuello.
cilindro("hombros", (0, 0, 1.2), 0.3, 0.12, "bronce", cuerpo, radio2=0.26)
cilindro("cuello", (0, 0, 1.3), 0.2, 0.1, "laton", cuerpo)
toro("cuello_aro", (0, 0, 1.35), 0.21, 0.018, "bronce", cuerpo)


def brazo(lado):
    nombre = "izq" if lado < 0 else "der"
    hombro = vacio(f"brazo_{nombre}", (lado * 0.41, 0, 1.12), cuerpo)
    esfera("hombro", (lado * 0.41, 0, 1.12), 0.085, "bronce", hombro)
    # El brazo cae hacia delante: del hombro al codo y del codo a la mano.
    codo_pos = Vector((lado * 0.5, -0.1, 0.84))
    mano_pos = Vector((lado * 0.46, -0.42, 0.78))
    tramo("brazo", Vector((lado * 0.41, 0, 1.12)), codo_pos, 0.04, "laton", hombro)
    codo = vacio(f"codo_{nombre}", codo_pos, hombro)
    esfera("codo", codo_pos, 0.06, "bronce", codo)
    tramo("antebrazo", codo_pos, mano_pos, 0.034, "laton", codo)
    cilindro("muneca", mano_pos, 0.05, 0.05, "bronce", codo, rot=(math.pi / 2, 0, 0))
    return codo, mano_pos


def tramo(nombre, a, b, radio, mat, padre):
    d = b - a
    ob = cilindro(nombre, (a + b) / 2, radio, d.length, mat, padre, lados=16)
    ob.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    return ob


# Mano derecha: plumero.
codo, mano = brazo(1)
plumero = vacio("plumero", mano, codo)
tramo("mango", mano, mano + Vector((0, -0.3, 0.22)), 0.014, "madera", plumero)
punta = mano + Vector((0, -0.3, 0.22))
for k in range(14):
    a = k * math.tau / 14
    d = Vector((math.cos(a) * 0.07, -0.16, 0.12 + math.sin(a) * 0.07))
    pl = esfera("pluma", punta + d * 0.55, (0.028, 0.028, 0.11), "pluma" if k % 2 else "marfil", plumero)
    pl.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
# Mano izquierda: pinza con un libro.
codo, mano = brazo(-1)
pinza = vacio("pinza", mano, codo)
for dz in (-0.045, 0.045):
    caja("dedo", mano + Vector((0, -0.09, dz)), (0.05, 0.16, 0.014), "hierro", pinza)
caja("libro", mano + Vector((0, -0.14, 0)), (0.2, 0.15, 0.05), "libro", pinza)
caja("libro_hojas", mano + Vector((0, -0.143, 0)), (0.19, 0.145, 0.036), "marfil", pinza)

# ---------------------------------------------------------------------------
# Cabina: cuenco de latón, cúpula de cristal, asiento, palancas y gato.
# ---------------------------------------------------------------------------

ZC = 1.62  # altura del borde de la cabina
RC = 0.36
cabina = vacio("cabina", (0, 0, ZC), cuerpo)
media_esfera("cuenco", (0, 0, ZC), RC, "laton", arriba=False, padre=cabina, grosor=0.015).scale = (1, 1, 0.62)
toro("cabina_aro", (0, 0, ZC), RC, 0.024, "bronce", cabina)
# La cúpula es alta, de campana, para que el gato quepa entero con las orejas.
ALTO_CUPULA = 0.64
media_esfera("cupula", (0, 0, ZC), RC - 0.01, "cristal", arriba=True, padre=cabina).scale = (1, 1, ALTO_CUPULA / (RC - 0.01))
esfera("cupula_remate", (0, 0, ZC + ALTO_CUPULA), 0.03, "laton", cabina)
cilindro("antena", (0, 0, ZC + ALTO_CUPULA + 0.14), 0.006, 0.26, "hierro", cabina, lados=8)
esfera("antena_bola", (0, 0, ZC + ALTO_CUPULA + 0.28), 0.022, "rojo", cabina)
# Suelo de la cabina, cojín y tablero de mandos.
cilindro("suelo_cabina", (0, 0, ZC - 0.03), RC - 0.03, 0.02, "madera", cabina)
esfera("cojin", (0, 0.07, ZC - 0.005), (0.19, 0.17, 0.045), "cuero", cabina)
caja("tablero", (0, -0.24, ZC + 0.03), (0.3, 0.09, 0.09), "madera", cabina, rot=(-0.5, 0, 0))
for k, x in enumerate((-0.09, -0.03, 0.03, 0.09)):
    esfera("boton", (x, -0.262, ZC + 0.072), 0.012, ("rojo", "luz", "marfil", "luz")[k], cabina)
palancas = []
for lado in (-1, 1):
    p = vacio(f"palanca_{'izq' if lado < 0 else 'der'}", (lado * 0.1, -0.17, ZC - 0.01), cabina)
    base = Vector((lado * 0.1, -0.17, ZC - 0.01))
    alto = base + Vector((lado * 0.015, -0.03 * lado, 0.17))
    tramo("palanca", base, alto, 0.008, "hierro", p)
    esfera("palanca_pomo", alto, 0.022, "rojo", p)
    esfera("palanca_base", base, 0.026, "bronce", p)
    palancas.append(alto)

# El gato: british gris de dibujos, de una pieza lisa (formas fundidas), con las patas delanteras en las palancas.


def fundido(nombre, bolas, mat, padre, blanco=None, resolucion=0.011):
    """Varias bolas fundidas en una sola malla lisa. `blanco(p)` dice qué caras van en blanco."""
    K = 1.74  # una metabola sola se queda en el 57 % de su radio
    mb = bpy.data.metaballs.new("mb_" + nombre)
    mb.resolution = resolucion
    mb.render_resolution = resolucion
    for pos, r in bolas:
        e = mb.elements.new()
        e.co = pos
        e.radius = r * K
    tmp = bpy.data.objects.new("mb_" + nombre, mb)
    bpy.context.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp)
    bpy.data.metaballs.remove(mb)
    me.name = nombre
    ob = bpy.data.objects.new(nombre, me)
    bpy.context.collection.objects.link(ob)
    me.materials.append(M[mat])
    me.materials.append(M["gatoBlanco"])
    for p in me.polygons:
        p.use_smooth = True
        if blanco and blanco(p.center):
            p.material_index = 1
    s = ob.modifiers.new("liso", "SMOOTH")
    s.factor = 0.8
    s.iterations = 6
    ob.parent = padre
    ob.matrix_parent_inverse = padre.matrix_world.inverted()
    return ob


def cadena(a, b, r0, r1, n):
    return [(a.lerp(b, i / (n - 1)), r0 + (r1 - r0) * i / (n - 1)) for i in range(n)]


gato = vacio("gato", (0, 0.07, ZC), cabina)
G = Vector((0, 0.08, ZC + 0.02))
manos = [p + Vector((0, 0.012, 0.012)) for p in palancas]

# Cuerpo de pera, sentado, con muslos gordos y las patas delanteras estiradas hasta los pomos.
cuerpo_bolas = [
    (G + Vector((0, 0.03, 0.075)), 0.125),
    (G + Vector((0, 0.015, 0.14)), 0.105),
    (G + Vector((0, -0.01, 0.2)), 0.085),
]
for lado in (-1, 1):
    cuerpo_bolas += [(G + Vector((lado * 0.1, 0.0, 0.05)), 0.075), (G + Vector((lado * 0.105, -0.075, 0.03)), 0.05), (G + Vector((lado * 0.1, -0.125, 0.022)), 0.036)]
    cuerpo_bolas += cadena(G + Vector((lado * 0.065, -0.05, 0.17)), manos[0 if lado < 0 else 1], 0.045, 0.036, 5)


torso = fundido("gato_cuerpo", cuerpo_bolas, "gato", gato)


def sobre(ob, desde, hacia=Vector((0, 1, 0))):
    """Punto de la superficie de `ob` que se encuentra yendo desde `desde` en la dirección `hacia`."""
    bpy.context.view_layer.update()
    ok, punto, normal, _ = ob.ray_cast(desde, hacia)
    return (punto, normal) if ok else (desde + hacia * 0.1, -hacia)


# Manchas blancas como piezas propias, de borde limpio: calcetines, babero.
for i, m in enumerate(manos):
    esfera("gato_mano", m + Vector((0, 0.008, 0.004)), (0.041, 0.047, 0.039), "gatoBlanco", gato)
for lado in (-1, 1):
    esfera("gato_pie", G + Vector((lado * 0.1, -0.128, 0.02)), (0.043, 0.05, 0.034), "gatoBlanco", gato)
pt, nrm = sobre(torso, G + Vector((0, -0.4, 0.15)))
babero = esfera("gato_babero", pt + Vector((0, 0.03, 0)), (0.05, 0.036, 0.062), "gatoBlanco", gato)

# Cabeza ancha y chata, de mofletes grandes, con las orejas pequeñas y redondas bien separadas.
C = G + Vector((0, -0.035, 0.315))
cabeza = vacio("gato_cabeza", C, gato)
cabeza_bolas = [(C, 0.098), (C + Vector((0, 0.01, 0.025)), 0.085)]
for lado in (-1, 1):
    cabeza_bolas += [
        (C + Vector((lado * 0.055, 0.0, -0.005)), 0.08),
        (C + Vector((lado * 0.07, -0.03, -0.04)), 0.066),
    ]


craneo = fundido("gato_craneo", cabeza_bolas, "gato", cabeza, None, 0.009)

# Hocico blanco y abultado (dos almohadillas y la barbilla), pegado a la cara.
frente, _ = sobre(craneo, C + Vector((0, -0.4, -0.04)))
hocico_bolas = [(frente + Vector((0, 0.012, -0.028)), 0.024)]
for lado in (-1, 1):
    hocico_bolas.append((frente + Vector((lado * 0.022, 0.008, 0.0)), 0.03))
fundido("gato_hocico", hocico_bolas, "gatoBlanco", cabeza, None, 0.006)
esfera("gato_nariz", frente + Vector((0, -0.018, 0.02)), (0.012, 0.008, 0.008), "nariz", cabeza)
for lado in (-1, 1):
    # Ojos grandes y naranjas, apoyados en la cara, con el párpado caído hacia el centro.
    pt, nrm = sobre(craneo, C + Vector((lado * 0.05, -0.4, 0.012)))
    ojo = pt + Vector((0, 0.0145, 0))
    esfera("gato_ojo", ojo, (0.03, 0.02, 0.032), "ojo", cabeza)
    esfera("gato_pupila", ojo + Vector((lado * -0.003, -0.013, -0.002)), (0.017, 0.01, 0.023), "negro", cabeza)
    esfera("gato_brillo", ojo + Vector((lado * -0.003 + 0.008, -0.021, 0.011)), 0.0055, "gatoBlanco", cabeza)
    parpado = esfera("gato_parpado", ojo + Vector((0, 0.003, 0.014)), (0.034, 0.024, 0.028), "gato", cabeza)
    parpado.rotation_euler = (0.3, lado * 0.45, 0)
    # Orejas de gato: triángulos pequeños de punta redondeada, abiertos hacia fuera.
    base, _ = sobre(craneo, C + Vector((lado * 0.078, 0.01, 0.4)), Vector((0, 0, -1)))
    oreja = cilindro("gato_oreja", base + Vector((lado * 0.006, 0, 0.022)), 0.042, 0.075, "gato", cabeza, radio2=0.006, lados=20)
    oreja.rotation_euler = (0.12, lado * 0.42, 0)
    oreja.scale = (1, 0.7, 1)
    dentro = cilindro("gato_oreja_dentro", base + Vector((lado * 0.006, -0.016, 0.02)), 0.029, 0.055, "nariz", cabeza, radio2=0.004, lados=20)
    dentro.rotation_euler = (0.12, lado * 0.42, 0)
    dentro.scale = (1, 0.5, 1)
    for k in (-1, 0, 1):
        tramo("gato_bigote", frente + Vector((lado * 0.035, 0.0, 0.0)), frente + Vector((lado * 0.15, 0.0, 0.005 + k * 0.024)), 0.0013, "marfil", cabeza)
# Boca: una uve invertida bajo la nariz.
for lado in (-1, 1):
    tramo("gato_boca", frente + Vector((0, -0.021, 0.012)), frente + Vector((lado * 0.018, -0.02, -0.006)), 0.002, "negro", cabeza)

# Cola gruesa, enroscada por el costado sobre el cojín, con la punta levantada.
cola = vacio("gato_cola", G + Vector((0.03, 0.13, 0.04)), gato)
ruta = [Vector((0.02, 0.13, 0.04)), Vector((0.1, 0.13, 0.035)), Vector((0.16, 0.08, 0.035)), Vector((0.185, 0.0, 0.035)), Vector((0.175, -0.07, 0.045)), Vector((0.15, -0.115, 0.075))]
cola_bolas = []
for i in range(len(ruta) - 1):
    cola_bolas += cadena(G + ruta[i], G + ruta[i + 1], 0.04 - i * 0.002, 0.04 - (i + 1) * 0.002, 4)[:-1]
cola_bolas.append((G + ruta[-1], 0.03))
fundido("gato_cola_malla", cola_bolas, "gato", cola)

# ---------------------------------------------------------------------------
# Exportar
# ---------------------------------------------------------------------------

os.makedirs(DESTINO, exist_ok=True)
for ob in bpy.data.objects:
    ob.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(DESTINO, "robot_gato.glb"), export_format="GLB", export_apply=True, use_selection=True, export_yup=True)

# ---------------------------------------------------------------------------
# Vistas del diseño
# ---------------------------------------------------------------------------

if VISTAS:
    escena = bpy.context.scene
    escena.render.engine = "BLENDER_EEVEE_NEXT"
    escena.render.resolution_x = 900
    escena.render.resolution_y = 1100
    escena.view_settings.view_transform = "Standard"
    mundo = bpy.data.worlds.new("mundo")
    mundo.use_nodes = True
    mundo.node_tree.nodes["Background"].inputs[0].default_value = (0.03, 0.025, 0.02, 1)
    mundo.node_tree.nodes["Background"].inputs[1].default_value = 1.0
    escena.world = mundo
    # Suelo de losas oscuras.
    bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, 0))
    bpy.context.active_object.data.materials.append(material("suelo", (0.16, 0.12, 0.09), 0, 0.6))

    def foco(pos, energia, tamano, color=(1, 0.9, 0.78)):
        bpy.ops.object.light_add(type="AREA", location=pos)
        l = bpy.context.active_object
        l.data.energy = energia
        l.data.size = tamano
        l.data.color = color
        l.rotation_euler = (Vector((0, 0, 1.1)) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()

    foco((-2.5, -3, 3.5), 220, 3)
    foco((3, -1.5, 2.2), 70, 2.5, (0.8, 0.85, 1))
    foco((0.5, 3, 3), 140, 2, (1, 0.7, 0.4))

    def vista(nombre, pos, mira, focal=50):
        bpy.ops.object.camera_add(location=pos)
        cam = bpy.context.active_object
        cam.data.lens = focal
        cam.rotation_euler = (Vector(mira) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
        escena.camera = cam
        escena.render.filepath = os.path.join(DESTINO, nombre)
        bpy.ops.render.render(write_still=True)

    vista("robot_frente.png", (2.1, -4.6, 1.8), (0, 0, 1.15))
    vista("robot_gato.png", (0.6, -1.7, 2.05), (0, 0.02, 1.9), 60)
    vista("robot_gato_lado.png", (1.6, -0.6, 2.0), (0, 0.03, 1.9), 60)
    vista("robot_espalda.png", (-2.4, 3.9, 1.9), (0, 0, 1.02))
    vista("robot_lado.png", (4.6, 0, 1.3), (0, 0, 1.02))
