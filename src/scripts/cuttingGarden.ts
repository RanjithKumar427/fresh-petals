import * as T from 'three';

const endZ = 2.6,
  eyeY = 1.68,
  fov = 39;
const halfHeight = Math.tan(T.MathUtils.degToRad(fov / 2)) * endZ;
const surface = eyeY - halfHeight;

// The final projection is the same rectangle and cover crop as the real <picture>.
// Relief is displaced along camera rays, preserving the final silhouette pixel for pixel.
function campaignGeometry(slide: HTMLElement, image: HTMLImageElement) {
  const frame = slide.getBoundingClientRect(),
    rect = image.getBoundingClientRect();
  const factor = Math.max(
    rect.width / image.naturalWidth,
    rect.height / image.naturalHeight,
  );
  const w = image.naturalWidth * factor,
    h = image.naturalHeight * factor;
  const [px, py] = getComputedStyle(image)
    .objectPosition.split(' ')
    .map((p) => parseFloat(p) / 100);
  const left = rect.left - frame.left + (rect.width - w) * px;
  const top = rect.top - frame.top + (rect.height - h) * py;
  const unit = (2 * halfHeight) / frame.height;
  const mesh = new T.PlaneGeometry(1, 1, 55, 40);
  const pos = mesh.attributes.position,
    uv = mesh.attributes.uv;
  const cx = frame.width < 760 ? 0.5 : 0.73;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i),
      v = 1 - uv.getY(i);
    const z =
      0.29 * Math.exp(-(((u - cx) / 0.22) ** 2 + ((v - 0.32) / 0.31) ** 2)) +
      0.035 * Math.sin(19 * u) * Math.cos(11 * v);
    const scale = 1 - z / endZ;
    pos.setXYZ(
      i,
      (left + u * w - frame.width / 2) * unit * scale,
      eyeY + (frame.height / 2 - top - v * h) * unit * scale,
      z,
    );
  }
  mesh.computeVertexNormals();
  return mesh;
}

function curvedShoot(near = false) {
  const geo = new T.PlaneGeometry(1, 1, near ? 44 : 7, near ? 24 : 14);
  // Relief is centered on leaves in the eucalyptus photograph. Each turns
  // toward the light independently while remaining attached to its stem.
  const blades = [
    [0.09, 0.24, 0.055, 0.08],
    [0.21, 0.47, 0.11, 0.14],
    [0.37, 0.33, 0.076, 0.1],
    [0.38, 0.64, 0.078, 0.12],
    [0.54, 0.76, 0.085, 0.14],
    [0.52, 0.36, 0.062, 0.11],
    [0.71, 0.44, 0.064, 0.09],
    [0.76, 0.81, 0.06, 0.12],
    [0.86, 0.62, 0.067, 0.14],
    [0.92, 0.9, 0.053, 0.076],
  ];
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i) + 0.5;
    let relief = 0;
    if (near) {
      blades.forEach(([u, v, rx, ry], index) => {
        const dx = (x + 0.5 - u) / rx;
        const dy = (y - v) / ry;
        const curvature = Math.max(0, 1 - dx * dx - dy * dy);
        relief += curvature * (0.075 + 0.038 * dx * (index % 2 ? 1 : -1));
      });
    }
    p.setXYZ(
      i,
      x + 0.04 * y * y,
      y,
      0.12 * Math.sin(3 * y) + 0.15 * x * x + 0.055 * x * y + relief,
    );
  }
  geo.computeVertexNormals();
  return geo;
}

function rosePetal() {
  const geo = new T.PlaneGeometry(1, 1, 10, 9),
    p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2,
      v = p.getY(i) + 0.5;
    const width = Math.pow(
      Math.max(0.001, Math.sin(Math.PI * Math.pow(v, 0.76))),
      0.57,
    );
    p.setXYZ(
      i,
      0.46 * u * width + 0.09 * v * v,
      v - 0.48 - 0.045 * (1 - u * u) * v ** 8,
      0.14 * u * u +
        0.12 * v * v +
        0.075 * u * v +
        0.025 * Math.cos(9 * u) * v ** 4,
    );
  }
  geo.computeVertexNormals();
  return geo;
}

export function createGarden(
  canvas: HTMLCanvasElement,
  slide: HTMLElement,
  hero: HTMLImageElement,
  images: Record<'flower' | 'leaf' | 'bouquet' | 'room', HTMLImageElement>,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: false,
    antialias: true,
    powerPreference: 'low-power',
  });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(fov, 1, 0.03, 100);
  const width = slide.clientWidth,
    height = slide.clientHeight,
    phone = width < 760;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.35, 1300 / width));
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  scene.fog = new T.FogExp2(0xf2dcd1, 0.042);
  const sky = new T.Mesh(
    new T.SphereGeometry(60, 120, 60),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      fragmentShader:
        'varying vec3 air; void main(){gl_FragColor=vec4(air,1.);}',
      vertexShader: `
      varying vec3 air;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      void main(){vec3 r=normalize(position);vec2 q=r.xy*3.8;
        float n=noise(q)+.48*noise(2.13*q)+.21*noise(5.1*q);
        vec3 c=mix(vec3(.96,.86,.79),vec3(.94,.84,.84),smoothstep(-.25,.5,r.y));
        c=mix(c,vec3(1.,.965,.92),smoothstep(.55,1.35,n)*.82);
        c+=.028*exp(-3.*abs(r.y+.06));air=c;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    }),
  );
  scene.add(sky);
  const sun = new T.DirectionalLight(0xffeee2, 2.0);
  sun.position.set(-4, 7, 3);
  scene.add(sun, new T.HemisphereLight(0xffeedd, 0xbe8278, 1.7));
  let seed = 712;
  const rand = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const textures = Object.fromEntries(
    Object.entries(images).map(([key, img]) => {
      const map = new T.Texture(img);
      map.colorSpace = T.SRGBColorSpace;
      map.needsUpdate = true;
      return [key, map];
    }),
  );
  function box(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    material: T.Material,
  ) {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  }
  // The photograph is projected from the position where the empty table first
  // comes into view. The wall, top and front have different depths. The shears
  // and loose stem stay registered to the top throughout the camera move.
  const referenceEye = new T.Vector3(-3.1, 1.55, 4.35);
  const focal = 1 / Math.tan(T.MathUtils.degToRad(fov / 2));
  const photoAspect = images.room.width / images.room.height;
  const roomMaterial = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    uniforms: {
      photo: { value: textures.room },
      eye: { value: referenceEye },
      focal: { value: focal },
      aspect: { value: photoAspect },
    },
    vertexShader: `varying vec3 spot;
      void main(){vec4 p=modelMatrix*vec4(position,1.);spot=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `uniform sampler2D photo;uniform vec3 eye;uniform float focal,aspect;
      varying vec3 spot;
      void main(){
        vec3 ray=spot-eye;vec2 uv=.5+.5*focal*ray.xy/(-ray.z)/vec2(aspect,1.);
        vec3 plaster=vec3(.65,.48,.33);
        vec3 sampled=texture2D(photo,clamp(uv,0.,1.)).rgb;
        float margin=max(.14-uv.x,uv.x-.94);
        vec3 wood=vec3(.39,.22,.12);
        float wall=smoothstep(.34,.39,uv.y);
        vec3 edge=mix(wood,plaster,wall);
        vec3 c=mix(sampled,edge,smoothstep(.0,.12,margin));
        float curtain=1.-smoothstep(2.9,5.7,spot.y);
        if(curtain<.01)discard;
        gl_FragColor=vec4(c,curtain);
        #include <colorspace_fragment>
      }`,
  });
  const backZ = referenceEye.z - (referenceEye.y - surface) / (0.29 / focal);
  const frontZ = referenceEye.z - (referenceEye.y - surface) / (0.86 / focal);
  const rearWall = new T.Mesh(new T.PlaneGeometry(36, 9), roomMaterial);
  rearWall.position.set(-2, 3, backZ - 0.025);
  scene.add(rearWall);
  const bench = new T.Mesh(
    new T.PlaneGeometry(13, frontZ - backZ),
    roomMaterial,
  );
  bench.rotation.x = -Math.PI / 2;
  bench.position.set(-1.7, surface, (frontZ + backZ) / 2);
  scene.add(bench);
  const oak = new T.MeshStandardMaterial({ color: 0x9a765a, roughness: 0.9 });
  box(13, 0.16, 0.13, -1.7, surface - 0.09, frontZ - 0.065, oak);
  const drawerFront = new T.MeshStandardMaterial({
    color: 0x9b775d,
    roughness: 0.84,
  });
  const underpull = new T.MeshStandardMaterial({
    color: 0x574331,
    roughness: 0.68,
  });
  for (const x of [-7.1, -4.95, -2.8, -0.65, 1.5, 3.65]) {
    box(2.13, 0.3, 0.1, x, surface - 0.32, frontZ - 0.19, drawerFront);
    box(0.25, 0.026, 0.047, x, surface - 0.29, frontZ - 0.113, underpull);
  }
  const underTable = new T.MeshBasicMaterial({ color: 0x856a56 });
  for (const x of [-7.7, 4.5])
    box(0.13, surface, 0.13, x, surface / 2, frontZ - 0.16, underTable);
  const floor = new T.Mesh(
    new T.PlaneGeometry(42, 22),
    new T.MeshBasicMaterial({ color: 0xc2ad99 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(-1, -0.01, 0);
  scene.add(floor);
  const bouquet = new T.Mesh(
    campaignGeometry(slide, hero),
    new T.MeshBasicMaterial({
      map: textures.bouquet,
      alphaTest: 0.14,
      side: T.DoubleSide,
      fog: false,
    }),
  );
  scene.add(bouquet);

  // Rooted stems share one world with the oak slab and the bouquet. Instances
  // on the near side of the lens leave the frame naturally as the camera passes.
  const shoots = curvedShoot(),
    dummy = new T.Object3D();
  const plants: {
    x: number;
    y: number;
    z: number;
    h: number;
    a: number;
    leaf: boolean;
  }[] = [];
  const plant = (
    x: number,
    y: number,
    z: number,
    h: number,
    a: number,
    leaf = false,
  ) => plants.push({ x, y, z, h, a, leaf });
  function vase(x: number, z: number, scale: number) {
    const glass = new T.Mesh(
      new T.LatheGeometry(
        [
          new T.Vector2(0.03, 0),
          new T.Vector2(0.2, 0.02),
          new T.Vector2(0.21, 0.3),
          new T.Vector2(0.15, 0.39),
          new T.Vector2(0.16, 0.43),
        ],
        24,
      ),
      new T.MeshPhongMaterial({
        color: 0x8bafa1,
        transparent: true,
        opacity: 0.33,
        side: T.DoubleSide,
        shininess: 95,
        depthWrite: false,
      }),
    );
    glass.position.set(x, surface, z);
    glass.scale.setScalar(scale);
    scene.add(glass);
    const rim = new T.Mesh(
      new T.TorusGeometry(0.16 * scale, 0.006 * scale, 5, 30),
      new T.MeshBasicMaterial({ color: 0xd9e3cb }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x, surface + 0.43 * scale, z);
    scene.add(rim);
    for (let i = 0; i < 9; i++)
      plant(
        x + (rand() - 0.5) * 0.19,
        surface + 0.1 * scale,
        z + (rand() - 0.5) * 0.19,
        scale * (0.72 + rand() * 0.59),
        (rand() - 0.5) * 2.4,
        i % 4 === 0,
      );
  }
  vase(-4.95, 0.63, 0.84);
  vase(-1.42, 0.22, 0.54);
  // A single near spray crosses the sightline during the turn.
  const nearLeaves = new T.MeshStandardMaterial({
    map: textures.leaf,
    color: 0xc7cdb3,
    roughness: 0.86,
    alphaTest: 0.4,
    alphaToCoverage: true,
    side: T.DoubleSide,
  });
  const foreground = new T.Mesh(curvedShoot(true), nearLeaves);
  foreground.position.set(-0.39, 0.44, 2.34);
  foreground.rotation.set(-0.027, -0.68, -0.221);
  foreground.scale.set(1.71, 1.18, 0.84);
  scene.add(foreground);
  plant(-3.11, 0.05, 4.51, 1.6, 0.62);
  const focusDistance = { value: 4.2 };
  for (const leaf of [false, true]) {
    const group = plants.filter((p) => p.leaf === leaf);
    const mat = new T.MeshBasicMaterial({
      map: leaf ? textures.leaf : textures.flower,
      alphaTest: 0.37,
      side: T.DoubleSide,
    });
    // Only the near stems need defocus. Keep small distant florets and the
    // campaign photograph sharp without applying a full-screen blur.
    mat.alphaToCoverage = true;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.focusDistance = focusDistance;
      shader.vertexShader =
        'varying float shootDepth;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nshootDepth = -mvPosition.z;',
        );
      shader.fragmentShader =
        'uniform float focusDistance; varying float shootDepth;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
        float radius=clamp((1./max(shootDepth,.3)-1./focusDistance)*.009,0.,.018);
        vec4 leaves=texture2D(map,vMapUv)*.4;
        leaves+=texture2D(map,vMapUv+vec2(radius,0.))*.15;
        leaves+=texture2D(map,vMapUv-vec2(radius,0.))*.15;
        leaves+=texture2D(map,vMapUv+vec2(0.,radius))*.15;
        leaves+=texture2D(map,vMapUv-vec2(0.,radius))*.15;
        diffuseColor*=leaves;`,
        );
    };
    const instances = new T.InstancedMesh(shoots, mat, group.length);
    group.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set((rand() - 0.5) * 0.18, p.a, (rand() - 0.5) * 0.47);
      dummy.scale.set(p.h * (leaf ? 1.45 : 0.78), p.h, 1);
      dummy.updateMatrix();
      instances.setMatrixAt(i, dummy.matrix);
      instances.setColorAt(
        i,
        new T.Color().setRGB(
          0.83 + 0.17 * rand(),
          0.75 + 0.21 * rand(),
          0.75 + 0.23 * rand(),
        ),
      );
    });
    scene.add(instances);
  }

  const count = phone ? 24 : 44;
  const petals = new T.InstancedMesh(
    rosePetal(),
    new T.MeshStandardMaterial({
      color: 0xffffff,
      side: T.DoubleSide,
      roughness: 0.72,
      metalness: 0,
    }),
    count,
  );
  scene.add(petals);
  petals.frustumCulled = false;
  const air = Array.from({ length: count }, (_, i) => {
    petals.setColorAt(
      i,
      new T.Color([0xe68c9c, 0xc66179, 0xeaa8b0, 0xf5cbbf, 0xd96b89][i % 5]),
    );
    return {
      x: rand() * 13 - 8,
      y: rand() * 7,
      z: rand() * 13 - 4,
      s: 0.045 + rand() * 0.095,
      phase: rand() * 8,
      rate: 0.14 + rand() * 0.23,
    };
  });
  const travellingPetal = new T.Mesh(
    rosePetal(),
    new T.MeshStandardMaterial({
      color: 0xd98488,
      roughness: 0.85,
      side: T.DoubleSide,
    }),
  );
  travellingPetal.scale.setScalar(0.2);
  scene.add(travellingPetal);
  const path = new T.CatmullRomCurve3([
    new T.Vector3(-3.9, 2.82, 7.6),
    new T.Vector3(-3.66, 2.38, 7.0),
    new T.Vector3(-2.48, 1.53, 5.42),
    new T.Vector3(-1.69, 1.36, 4.38),
    new T.Vector3(-0.57, 1.47, 3.23),
    new T.Vector3(0, eyeY, endZ),
  ]);
  const look = new T.CatmullRomCurve3([
    new T.Vector3(-6.0, 9, 1),
    new T.Vector3(-6.0, 6.7, 0.5),
    new T.Vector3(-4.2, 1.46, -0.8),
    new T.Vector3(-3.6, 1.38, 0.1),
    new T.Vector3(-0.45, 1.49, -0.3),
    new T.Vector3(0, eyeY, -1),
  ]);
  const aim = new T.Vector3();
  // This point is where the stems meet the table. The campaign photograph
  // crops there. Keep that join just below the screen during the last turn.
  const stemOrigin = new T.Vector3(phone ? 0.05 : 0.83, surface, 0);
  const screenPoint = new T.Vector3();
  let previousTime = 0;
  let slowSeconds = 0;
  function draw(progress: number, time: number) {
    // Lower only the temporary canvas resolution if the active camera repeatedly
    // misses its frame budget. The catalogue photo always retains its native crop.
    const interval = time - previousTime;
    previousTime = time;
    if (progress > 0 && interval > 0 && interval < 0.7) {
      slowSeconds =
        interval > 0.045
          ? slowSeconds + interval
          : Math.max(0, slowSeconds - interval);
      if (slowSeconds >= 0.32) {
        const ratio = renderer.getPixelRatio();
        const floor = Math.min(1, 570 / width);
        if (ratio > floor + 0.01)
          renderer.setPixelRatio(Math.max(floor, ratio * 0.8));
        slowSeconds = 0;
      }
    }
    path.getPoint(progress, camera.position);
    look.getPoint(progress, aim);
    camera.lookAt(aim);
    // Desktop engages earlier and pitches harder (easing to the phone rate
    // late in the turn), so the wrap's lower edge stays below the frame.
    const liftFrom = phone ? 0.72 : 0.55;
    if (progress > liftFrom && progress < 1) {
      camera.updateMatrixWorld();
      const cutoff = screenPoint.copy(stemOrigin).project(camera).y;
      const pitch = phone ? 1.05 : T.MathUtils.lerp(1.42, 1.05, T.MathUtils.smoothstep(progress, 0.78, 0.87));
      const lift = T.MathUtils.clamp((cutoff + 1.024) * pitch, 0, phone ? 0.42 : 0.68);
      const engage = phone ? T.MathUtils.smoothstep(progress, 0.72, 0.81) : T.MathUtils.smoothstep(progress, 0.55, 0.69);
      const release = 1 - T.MathUtils.smoothstep(progress, 0.99, 1);
      aim.y += lift * engage * release;
      camera.lookAt(aim);
    }
    focusDistance.value = T.MathUtils.lerp(
      4.2,
      endZ,
      T.MathUtils.smoothstep(progress, 0.46, 0.94),
    );
    sky.position.copy(camera.position);
    travellingPetal.position.set(
      -3.7 + 0.2 * Math.sin(time * 0.63) + 1.12 * progress,
      5.12 - 0.19 * Math.sin(time * 0.38) - 3.22 * progress,
      3.6 + progress * 0.35,
    );
    travellingPetal.rotation.set(
      0.2 + 0.72 * Math.sin(time * 0.8),
      0.64 * time,
      0.78 + 0.45 * Math.sin(time * 0.6),
    );
    air.forEach((p, i) => {
      const t = time * p.rate + p.phase;
      dummy.position.set(
        p.x + 0.74 * Math.sin(0.83 * t) + 0.29 * Math.sin(2.1 * t),
        7.25 - ((p.y + time * p.rate) % 7.5),
        p.z + 0.25 * Math.cos(1.3 * t),
      );
      dummy.rotation.set(
        1.1 * Math.sin(1.5 * t),
        1.6 * t,
        0.7 * Math.cos(2.2 * t) + 0.25 * t,
      );
      const near = T.MathUtils.smoothstep(
        dummy.position.distanceTo(camera.position),
        0.65,
        1.55,
      );
      dummy.scale.setScalar(p.s * near);
      dummy.updateMatrix();
      petals.setMatrixAt(i, dummy.matrix);
    });
    petals.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
  }
  function dispose() {
    const shapes = new Set<T.BufferGeometry>(),
      materials = new Set<T.Material>();
    scene.traverse((o) => {
      if (o instanceof T.Mesh) {
        shapes.add(o.geometry);
        materials.add(o.material);
        if (o instanceof T.InstancedMesh) o.dispose();
      }
    });
    shapes.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    Object.values(textures).forEach((t) => t.dispose());
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return { draw, dispose };
}
