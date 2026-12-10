/**
 * ¿Es una gráfica integrada (de las que van dentro del procesador)? Se decide
 * por el nombre que da el navegador; si no se reconoce, se supone que no.
 */
export function esIntegrada(nombre: string): boolean {
  if (/NVIDIA|GeForce|RTX|GTX|Quadro|Radeon RX|Radeon Pro|\bArc\b/i.test(nombre)) return false;
  return /Intel|Iris|UHD|HD Graphics|Radeon\(TM\) Graphics|Radeon Graphics|Vega|Microsoft Basic|SwiftShader|llvmpipe/i.test(nombre);
}
