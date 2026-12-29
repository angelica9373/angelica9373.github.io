// ============================================================
// Something enormous, far away: a whale that drifts past behind
// the fish, half lost in the haze.
// ============================================================
import * as T from "./vendor/three.js";
import { shared, WATER, clamp } from "./kit.js";
import { sculpt, geometry, ball, limb, blend } from "./sculpt.js";

const LENGTH = 26;          // nose to tail
export function buildWhale(light) {
  const sdf = (x, y, z) => { // nose at x = -1, tail at 1
    const a = Math.abs(z), w = Math.min(1, Math.max(0, (a - 0.12) / 0.4)); let d = ball(x, y, z, -0.42, 0, 0, 0.56, 0.205, 0.19); d = blend(d, ball(x, y, z, -0.72, -0.05, 0, 0.30, 0.15, 0.15), 0.12); d = blend(d, limb(x, y, z, [-0.1, 0.01, 0], [0.92, 0.04, 0], 0.17, 0.028), 0.16);
    d = blend(d, ball(x, y, a, 1.0 + a * 0.28, 0.045, 0.13, 0.085, 0.018, 0.17), 0.05);                                                 // the flukes
    d = blend(d, ball(x, y, a, -0.36 + w * 0.26, -0.13 - w * 0.17, 0.36, 0.085, 0.03 + 0.05 * w, 0.27) + 0.0, 0.06);                         // long front fins
    return blend(d, ball(x, y, z, 0.42, 0.13, 0, 0.09, 0.07, 0.016), 0.05);
  };
  const m = sculpt(sdf, [-1.1, -0.5, -0.72], [1.24, 0.32, 0.72], light ? 0.034 : 0.026), g = geometry(m), pivot = { x: 0, on: 0, gone: 9 };
  const mesh = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, side: T.DoubleSide, uniforms: { ...shared, uSee: { value: 0 } },
    vertexShader: `uniform float uT; varying vec3 vP, vN, vO; void main() { vO = position; vec3 q = position; float k = smoothstep(-.4, 1.1, q.x); q.y += sin(uT * .75 - q.x * 1.9) * .13 * k * k + sin(uT * .75) * .012; if (abs(q.z) > .16 && q.x < .3) q.y += sin(uT * .5) * .22 * (abs(q.z) - .16);
      vec4 p = modelMatrix * vec4(q, 1.); vP = p.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `precision highp float; ${WATER} uniform float uSee; varying vec3 vP, vN, vO; void main() {
      vec3 n = normalize(vN), v = normalize(cameraPosition - vP); float under = smoothstep(.02, -.10, vO.y - .02 * sin(vO.x * 9.)) * smoothstep(.35, .05, vO.x), t = texture2D(uNoise, vO.xy * 1.3 + vO.z).r;
      float groove = smoothstep(.35, .0, abs(fract(atan(vO.z, -vO.y) * 7.) - .5)) * under * smoothstep(-.02, -.3, vO.x + .1); vec3 alb = mix(vec3(.10, .17, .24) * (.7 + .7 * t), vec3(.52, .62, .66), under * .85); alb *= 1. - .55 * groove; alb = mix(alb, vec3(.55, .62, .62), smoothstep(.13, .06, texture2D(uNoise, vO.xz * 3.1 + vO.y).b) * .35);
      float mouth = smoothstep(.010, .0, abs(vO.y + .035 + .10 * pow(max(-vO.x - .45, 0.), 1.5) - .05 * smoothstep(-.55, -.42, vO.x))) * smoothstep(-.40, -.46, vO.x); alb *= 1. - .7 * mouth; float eye = length(vec2(vO.x + .43, vO.y + .02)); alb = mix(alb, vec3(.01), smoothstep(.017, .013, eye)); alb += .9 * smoothstep(.006, .003, length(vec2(vO.x + .436, vO.y + .013)));
      float c = caustics(vP * .45, 1.); vec3 col = alb * (uSea[1] * .35 + uSea[2] * (.5 + .5 * n.y) * .32 + vec3(.7, 1., .95) * max(dot(n, uSun), 0.) * (.25 + c * .9)) + uSea[2] * pow(1. - max(dot(n, v), 0.), 3.) * .10;
      float d = length(vP - cameraPosition); gl_FragColor = vec4(mix(waterColor(-v, cameraPosition.y), col * vec3(.55, .75, .9), .82), uSee); }`,
  })); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = -4; mesh.scale.setScalar(LENGTH / 2.2);
  return { mesh, // see: 0 to 1. It swims in from the right each time you arrive, and comes around again later
    update(dt, see, camera) { // across: where its middle sits in the picture, 0 at the center, 1 at the right edge
      if (see <= 0.02) pivot.gone += dt; const tall = camera.aspect < 0.9; if (see > 0.02) { if (pivot.gone > 2) pivot.x = tall ? 1.15 : 0.95; pivot.gone = 0; } mesh.visible = see > 0.02; if (!mesh.visible) return;
      pivot.x -= dt * (tall ? 0.055 : 0.022); const edge = tall ? 3.2 : 1.9; if (pivot.x < -edge) pivot.x = edge; mesh.material.uniforms.uSee.value = clamp(see * 1.4);
      const t = shared.uT.value; mesh.position.set(pivot.x, (tall ? 0.20 : 0.40) + Math.sin(t * 0.13) * 0.03, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(tall ? 44 : 38).add(camera.position); mesh.rotation.set(0.10, 0.10 + Math.atan2(camera.position.x - mesh.position.x, camera.position.z - mesh.position.z) + Math.sin(t * 0.09) * 0.06, Math.sin(t * 0.17) * 0.035);
    } };
}
