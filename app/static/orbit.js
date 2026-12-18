// Perspective Earth and satellite viewer. Geographic context only, independent of hourly readings.
(() => {
  const canvas = $("earth"),
    sky = $("stars"),
    fg = $("orbit"),
    scene = $("space"),
    markers = $("marks");
  const { sin, cos, sqrt, PI, abs, min, max } = Math,
    deg = PI / 180,
    D = 2.7,
    F = sqrt(D * D - 1);
  const sources = ["https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg", "https://unpkg.com/three-globe/example/img/earth-night.jpg", "https://threejs.org/examples/textures/planets/earth_clouds_1024.png"];
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: true,
  });
  const layer = fg.getContext("2d");
  let W,
    H,
    X,
    Y,
    R,
    small,
    dpr,
    anim = 0,
    t = 0,
    paused = reduceMotion.matches,
    inView = false,
    loaded = false,
    last = 0;
  let lng = reduceMotion.matches ? 76 : 96,
    lat = reduceMotion.matches ? 12 : 19,
    targetLng = 76,
    targetLat = 12,
    zoom = reduceMotion.matches ? 1 : 0.63,
    targetZoom = 1,
    drag,
    trip = -1,
    tripTime = 0,
    stopCam = false;
  const tourOrder = [
    "Islamabad",
    "Karachi",
    "Lahore",
    "Quetta",
    "Peshawar",
    "Hyderabad",
    "Faisalabad",
    "Multan",
    "Rawalpindi",
    "Gujranwala",
  ];
  let project,
    program,
    loc = {},
    fallback,
    sceneChanged = true;
  const center = () => {
    targetLng = 76;
    targetLat = 12;
    targetZoom = 1;
    stopCam = false;
  };
  const cap = (v, a, b) => max(a, min(v, b));
  const large = () => $("atlas").classList.contains("big");
  const vertex = `#version 300 es
 void main(){
   vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
   gl_Position=vec4(p*2.-1.,0.,1.);
 }`;
  const fragment = `#version 300 es
 precision highp float;
 uniform vec3 disk;
 uniform vec2 angle;
 uniform float clock;
 uniform sampler2D ground,lights,vapor;
 out vec4 result;
 const float D=2.7;
 const float F=2.50798724;
 const float PI=3.14159265;
 vec2 uv(vec3 n){
   vec3 p=vec3(n.x,n.y*cos(angle.y)+n.z*sin(angle.y),n.z*cos(angle.y)-n.y*sin(angle.y));
   return vec2(0.5+(angle.x+atan(p.x,p.z))/(2.*PI),.5-asin(clamp(p.y,-1.,1.))/PI);
 }
 void main(){
  vec2 p=(gl_FragCoord.xy-disk.xy)/disk.z;
  float r=length(p);
  if(r>1.24){result=vec4(0);return;}
  vec3 sun=normalize(vec3(-.80,.45,-.47));
  float side=max(.0,dot(p,sun.xy));
  vec3 rimColor=mix(vec3(.13,.30,.67),vec3(.42,.70,1.),side);
  if(r>=1.){
    float d=r-1.;
    float a=(.08+1.04*side)*(.70*exp(-d*108.)+.28*exp(-d*24.)+.08*exp(-d*13.));
    result=vec4(rimColor+vec3(.33,.19,.08)*exp(-d*240.)*side,a);
    return;
  }
  float b=F*F+r*r;
  float k=(D*F-F*sqrt(1.-r*r))/b;
  vec3 n=normalize(vec3(p*k,D-F*k));
  vec2 tex=uv(n);
  float mu=dot(n,sun);
  float daylight=smoothstep(-.14,.19,mu);
  float illumination=.16+.84*sqrt(max(0.,mu));
  vec3 land=texture(ground,tex).rgb;
  vec3 night=texture(lights,tex).rgb;
  float power=max(0.,night.r-.035);
  float ocean=1.-smoothstep(.01,.08,land.r);
  vec3 blue=vec3(.04,.18,.38);
  vec3 day=mix(land*vec3(.87,.96,1.08),blue,ocean*.74)*illumination;
  vec3 dark=vec3(.010,.032,.071)+land*vec3(.11,.17,.24)+night*vec3(.18,.24,.33);
  vec3 c=mix(dark,day,daylight);
  vec3 bulb=vec3(1.,.66,.32)*pow(power,.72)*1.42;
  c+=bulb*(1.-smoothstep(-.25,.08,mu));
  float z=.006;
  float cloudK=(D*F-sqrt(max(0.,F*F*(1.-r*r)+b*(2.*z+z*z))))/b;
  vec2 cloudUV=uv(normalize(vec3(p*cloudK,D-F*cloudK)))+vec2(clock*.00055,0.);
  float cloud=texture(vapor,cloudUV).a;
  c=mix(c,mix(vec3(.28,.38,.55),vec3(1.),daylight*illumination),clamp(.99*cloud,0.,1.));
  vec3 v=normalize(vec3(-p,F));
  float edge=1.-max(0.,dot(v,n));
  c+=vec3(.08,.23,.49)*pow(edge,2.7)*(.24+side);
  c=mix(c,rimColor,pow(edge,6.)*(.23+.77*side));
  c+=vec3(.68,.87,1.)*pow(edge,15.)*side;
  result=vec4(c,1.);
 }`;
  function shader(type, src) {
    const o = gl.createShader(type);
    gl.shaderSource(o, src);
    gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o));
    return o;
  }
  function texture(image, i) {
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.uniform1i(gl.getUniformLocation(program, ["ground", "lights", "vapor"][i]), i);
  }
  function init(images) {
    if (!gl) throw Error("WebGL unavailable");
    program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    gl.useProgram(program);
    images.forEach(texture);
    for (const s of ["angle", "disk", "clock"]) loc[s] = gl.getUniformLocation(program, s);
  }
  function resize() {
    W = scene.clientWidth;
    H = scene.clientHeight;
    if (!W || !H) return;
    small = W <= (view === "trends" ? 759 : 730) && !large();
    dpr = min(devicePixelRatio || 1, 1.7, 2250 / W);
    for (const c of [fg, sky, canvas]) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    layer.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = sky.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    let seed = 993;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < (W * H) / 860; i++) {
      const x = rand() * W,
        y = rand() * H;
      g.fillStyle = "rgba(185,214,255," + (0.12 + rand() * 0.64) + ")";
      g.beginPath();
      g.arc(x, y, 0.23 + rand() ** 4 * 0.84, 0, 7);
      g.fill();
    }
    if (!anim) redraw();
    sceneChanged = true;
  }
  function layout() {
    X = (large() ? 0.5 : small ? 0.5 : W < 980 ? 0.753 : 0.726) * W;
    R = (large() ? min(H, W) * 0.416 : small ? min(W * 0.61, 285) : min(H * 0.912, W * 0.357)) * zoom;
    Y = large() ? H * 0.5 : small ? H - 296 + R : H * 0.106 + min(H * 0.912, W * 0.357);
    if (!large() && !small && W < 1150) Y = H * 0.18 + min(H * 0.912, W * 0.357);
    if (small && trip !== -1) Y = H - 296 + min(W * 0.61, 285);
    if (view === "trends") {
      R = small ? W * 1.37 : W * 0.81;
      X = W * (small ? 0.52 : 0.87);
      Y = R + H * (small ? 0.77 : 0.43);
    }
    const sn = sin(lat * deg),
      cs = cos(lat * deg);
    project = ([a, b]) => {
      const l = (b - lng) * deg,
        m = a * deg;
      const x = cos(m) * sin(l),
        y = sin(m) * cs - cos(m) * cos(l) * sn,
        z = sin(m) * sn + cos(m) * cos(l) * cs;
      const k = (R * F) / (D - z);
      return [X + x * k, Y - y * k, z];
    };
  }
  function renderEarth() {
    if (fallback) {
      fallback();
      return;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform3f(loc.disk, X * dpr, canvas.height - Y * dpr, R * dpr);
    gl.uniform2f(loc.angle, lng * deg, lat * deg);
    gl.uniform1f(loc.clock, t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const labelDefs = [
    ["Islamabad", 1, -52],
    ["Lahore", 1, 2],
    ["Karachi", -1, 27],
    ["Quetta", -1, -22],
  ];
  function goMap(name) {
    if (large()) toggleFull();
    closeRelief();
    if (name) focusCity(name);
    document
      .querySelector(".intro")
      .scrollIntoView({ behavior: reduceMotion.matches ? "instant" : "smooth", block: "start" });
  }
  for (const name of cities) {
    const b = document.createElement("button");
    b.className = "orbCity";
    b.innerHTML = "<i></i><b>" + name + "</b>";
    b.onclick = () => goMap(name);
    b.title = "Explore " + name + " on the map";
    markers.append(b);
  }
  function labels() {
    const compact = small || W < 980;
    let idx = 0;
    for (const b of markers.children) {
      const name = cities[idx++],
        def =
          trip < 0
            ? labelDefs.find((d) => d[0] === name)
            : name === tourOrder[trip]
              ? [name, 1, -36]
              : null;
      if (!def || (compact && name === "Quetta" && trip < 0)) {
        b.hidden = true;
        continue;
      }
      const [x, y, z] = project(names[name]),
        side = def[1],
        rise = def[2] * (compact ? 0.8 : 1);
      const length = compact ? 36 : min(86, R * 0.175);
      const width = b.querySelector("b");
      const end = x + length * side,
        top = y + rise;
      if (
        z < 1 / D + 0.025 ||
        top < 24 ||
        top > H - 29 ||
        end < (large() || small ? 0 : W * 0.365) + (side < 0 ? 80 : 0) ||
        end > W - (side > 0 ? 89 : 0)
      ) {
        b.hidden = true;
        continue;
      }
      b.hidden = false;
      b.style.transform = "translate(" + x + "px," + y + "px)";
      width.style.transform =
        "translate(" +
        (side < 0 ? "calc(-100% - " + length + "px)" : length + "px") +
        ",calc(-50% + " +
        rise +
        "px))";
      layer.beginPath();
      layer.moveTo(x, y);
      layer.lineTo(end - side * length * 0.4, top);
      layer.lineTo(end, top);
      layer.strokeStyle = "#d0e3ffae";
      layer.lineWidth = 1;
      layer.stroke();
    }
  }
  // Assemble and project a small observation satellite, with articulated solar wings.
  function satellite(x, y, size, angle) {
    const polys = [],
      tilt = 0.73 + 0.2 * sin(t * 0.43),
      yaw = 0.32 + 0.23 * cos(t * 0.19);
    function vertex([x, y, z]) {
      const a = x * cos(yaw) + z * sin(yaw),
        b = z * cos(yaw) - x * sin(yaw);
      return [a, y * cos(tilt) - b * sin(tilt), b * cos(tilt) + y * sin(tilt)];
    }
    function poly(p, c, edge = "#142539") {
      const v = p.map(vertex);
      polys.push([v.reduce((s, q) => s + q[2], 0) / v.length, v, c, edge]);
    }
    function box(x, y, z, w, h, d, c) {
      const a = x - w / 2,
        b = x + w / 2,
        e = y - h / 2,
        f = y + h / 2,
        j = z - d / 2,
        k = z + d / 2;
      poly(
        [
          [a, e, j],
          [a, e, k],
          [a, f, k],
          [a, f, j],
        ],
        c[0],
      );
      poly(
        [
          [a, f, j],
          [b, f, j],
          [b, f, k],
          [a, f, k],
        ],
        c[1],
      );
      poly(
        [
          [a, e, k],
          [a, f, k],
          [b, f, k],
          [b, e, k],
        ],
        c[2],
      );
    }
    const metal = ["#66788f", "#44556e", "#dadee1"],
      foil = ["#ba8440", "#715135", "#f8c36b"];
    for (const s of [-1, 1]) {
      box(s * 19, 0, 0, 16, 2, 2, metal);
      for (let i = 0; i < 3; i++) {
        const u = s * (32 + i * 16);
        box(u, 0, 0, 15.6, 23, 1.3, ["#9caecb", "#93acce", "#243e6a"]);
        for (let j = -1; j <= 1; j++)
          for (let k = -2; k <= 2; k++) {
            let a = u + j * 4.8,
              b = k * 4.25;
            poly(
              [
                [a - 2.2, b - 2, 1],
                [a - 2.2, b + 2, 1],
                [a + 2.2, b + 2, 1],
                [a + 2.2, b - 2, 1],
              ],
              k % 2 ? "#304e82" : "#203c6d",
              "#809abc",
            );
          }
      }
    }
    box(0, 0, 0, 26, 22, 19, metal);
    box(0, 0, 11, 22, 18, 6, foil);
    box(-7, 0, 14, 2, 18, 1, metal);
    box(7, 0, 14, 2, 18, 1, metal);
    box(0, 0, 17, 10, 11, 6, metal);
    box(0, 0, 21, 7, 8, 4, ["#21334a", "#697c9b", "#162135"]);
    box(-8, 0, 23, 1, 1, 21, metal);
    layer.save();
    layer.translate(x, y);
    layer.rotate(angle);
    layer.scale(size, size);
    for (const [, v, c, edge] of polys.sort((a, b) => a[0] - b[0])) {
      layer.beginPath();
      for (const [a, b, z] of v) layer.lineTo((a * 360) / (360 - z), (b * 360) / (360 - z));
      layer.closePath();
      layer.fillStyle = c;
      layer.fill();
      layer.strokeStyle = edge;
      layer.lineWidth = 0.44;
      layer.stroke();
    }
    layer.restore();
  }
  function tracks() {
    const path = (a, r, k, inc) => {
      const x = r * cos(a),
        y = r * sin(a) * cos(k),
        z = r * sin(a) * sin(k),
        m = (R * F) / (D - z);
      return [X + m * (x * cos(inc) - y * sin(inc)), Y - m * (y * cos(inc) + x * sin(inc)), z];
    };
    layer.save();
    for (const [r, k, inc, dash] of [
      [1.19, 0.39, -0.22, false],
      [1.33, 1.27, -0.36, true],
    ]) {
      layer.beginPath();
      let moving = false;
      for (let i = 0; i <= 420; i++) {
        const [x, y, z] = path((i * 2 * PI) / 420, r, k, inc);
        if ((x - X) ** 2 + (y - Y) ** 2 < R ** 2 && z < 1 / D) {
          moving = false;
          continue;
        }
        if (moving) layer.lineTo(x, y);
        else layer.moveTo(x, y);
        moving = true;
      }
      layer.strokeStyle = dash ? "#b4d2fb5e" : "#b4d2fb9c";
      layer.lineWidth = 0.9;
      layer.setLineDash(dash ? [4, 6] : []);
      layer.stroke();
    }
    layer.restore();
    const a = (small ? 2.29 : 2.63) - (small ? 0.043 : 0.133) * sin(t * 0.245);
    const [x, y] = path(a, 1.19, 0.39, -0.22);
    if (large() || (small && trip < 0) || (!small && x > W * 0.396))
      satellite(x, y, small ? 0.58 : cap(R / 417, 0.61, 1.26), -0.82 + 0.12 * sin(t * 0.23));
  }
  function redraw() {
    if (!loaded || !W || !H || !inView) return;
    layout();
    renderEarth();
    layer.clearRect(0, 0, W, H);
    if (view === "trends") {
      const x = W * (small ? 0.68 : 0.724) + Math.sin(t * 0.21) * W * 0.028,
        y = H * (small ? 0.692 : 0.337) + H * 0.065 * Math.cos(t * 0.28);
      layer.beginPath();
      layer.moveTo(0, H * 1.3);
      layer.quadraticCurveTo(x * 0.65, y - H * 0.14, x, y);
      layer.quadraticCurveTo(W * 0.91, y + H * 0.04, W * 1.1, H * 0.8);
      layer.setLineDash([4, 6]);
      layer.lineWidth = 1;
      layer.strokeStyle = "#c5e2ff82";
      layer.stroke();
      layer.setLineDash([]);
      satellite(x, y, small ? 0.98 : Math.min(W / 560, 3.3), -0.95 + 0.13 * Math.sin(t * 0.24));
      layer.save();
      layer.translate(x, y);
      layer.rotate(-0.32);
      const beam = layer.createLinearGradient(0, 10, 0, H * 0.69);
      beam.addColorStop(0, "rgba(137,193,255,.55)");
      beam.addColorStop(1, "rgba(60,145,255,0)");
      layer.fillStyle = beam;
      layer.beginPath();
      layer.moveTo(0, 15);
      layer.lineTo(-H * 0.32, H * 0.74);
      layer.lineTo(H * 0.32, H * 0.74);
      layer.fill();
      layer.restore();
    } else {
      tracks();
      labels();
    }
  }
  function tick(now) {
    anim = 0;
    if (!loaded || !inView || document.hidden) return;
    const dt = min(0.14, (now - last) / 1000);
    const moving = abs(lng - targetLng) + abs(lat - targetLat) + abs(zoom - targetZoom) > 0.006;
    if (!paused || moving || sceneChanged) {
      if (dt > (drag || moving ? 0.016 : 0.033) || sceneChanged) {
        last = now;
        sceneChanged = false;
        if (!paused) {
          t += dt;
          if (trip >= 0) {
            tripTime += dt;
            if (tripTime > 5.2) choose(trip + 1);
          } else if (!drag && !stopCam) targetLng = 76 + 6 * sin(t * 0.13);
        }
        const rate = drag || reduceMotion.matches ? 1 : 1 - Math.exp(-dt * (t < 2 ? 1.9 : 3.45));
        lng += (targetLng - lng) * rate;
        lat += (targetLat - lat) * rate;
        zoom += (targetZoom - zoom) * rate;
        redraw();
      }
      anim = requestAnimationFrame(tick);
    }
  }
  function wake() {
    sceneChanged = true;
    if (!anim) anim = requestAnimationFrame(tick);
  }
  function updateControls() {
    $("spin").innerHTML = icon(paused ? "play" : "pause");
    $("spin").title = paused ? "Play motion" : "Pause motion";
    $("spin").setAttribute("aria-label", $("spin").title);
    $("tourPanel").hidden = trip < 0;
    $("tour").innerHTML = icon(trip < 0 ? "play" : "close") + (trip < 0 ? "City tour" : "End tour");
    wake();
  }
  function choose(i) {
    trip = (i + cities.length) % cities.length;
    tripTime = 0;
    const city = tourOrder[trip],
      a = names[city];
    targetLng = a[1] + (small ? 5 : trip % 2 ? 5 : -3);
    targetLat = a[0] - (large() ? 0 : trip % 2 ? 11 : 14);
    targetZoom = large() ? 2.65 : small ? 1.52 : trip % 2 ? 1.97 : 1.58;
    $("visitCity").textContent = city + " ›";
    updateControls();
  }
  function reset() {
    trip = -1;
    center();
    updateControls();
  }
  function toggleFull() {
    $("atlas").classList.toggle("big");
    document.body.style.overflow = large() ? "hidden" : "";
    if (trip >= 0) choose(trip);
    resize();
    wake();
  }
  $("wideEarth").onclick = toggleFull;
  $("homeEarth").onclick = () => {
    t = 0;
    reset();
  };
  $("spin").onclick = () => {
    paused = !paused;
    updateControls();
  };
  $("tour").onclick = () => {
    if (trip >= 0) return reset();
    paused = false;
    choose(0);
  };
  $("prevCity").onclick = () => choose(trip - 1);
  $("nextCity").onclick = () => choose(trip + 1);
  $("endTour").onclick = reset;
  $("visitCity").onclick = () => {
    const name = tourOrder[trip];
    reset();
    goMap(name);
  };
  $("explore").onclick = () => goMap();
  scene.addEventListener("pointerdown", (e) => {
    if (view === "trends" || e.target.closest("button")) return;
    scene.setPointerCapture(e.pointerId);
    drag = [e.clientX, e.clientY, lng, lat];
    stopCam = true;
    trip = -1;
    targetZoom = 1;
    updateControls();
  });
  scene.addEventListener("pointermove", (e) => {
    if (!drag) return;
    targetLng = drag[2] - ((e.clientX - drag[0]) * 54) / R;
    targetLat = cap(drag[3] + ((e.clientY - drag[1]) * 54) / R, -75, 75);
    wake();
  });
  scene.onlostpointercapture = () => {
    drag = null;
  };
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && large()) toggleFull();
  });
  window.addEventListener("hashchange", () => {
    if (large()) toggleFull();
    if (trip >= 0) reset();
    resize();
    wake();
  });
  reduceMotion.addEventListener("change", (e) => {
    paused = e.matches;
    updateControls();
  });
  document.addEventListener("visibilitychange", wake);
  new ResizeObserver(resize).observe(scene);
  new IntersectionObserver((entries) => {
    inView = entries[0].isIntersecting;
    if (inView) {
      resize();
      wake();
    }
  }).observe(scene);
  function theme(k) {
    document.documentElement.dataset.theme = k;
    $("lighting").innerHTML = icon(k === "dark" ? "sun" : "moon");
    shades[1] = k === "dark" ? "#e8f0fd" : "#1f2937";
    shades[0] = k === "dark" ? "#649bff" : "#2563eb";
    if (view === "trends") {
      plotHistory();
      drawEpisode();
    }
  }
  $("lighting").onclick = () => {
    const k = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    theme(k);
    localStorage.setItem("observatory-theme", k);
  };
  theme(localStorage.getItem("observatory-theme") || "dark");
  resize();
  updateControls();
  Promise.all(
    sources.map(async (src) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = src;
      await img.decode();
      return img;
    }),
  )
    .then((images) => {
      try {
        init(images);
      } catch {
        cpu(images);
      }
      loaded = true;
      wake();
    })
    .catch(() => {
      cpu([]);
      loaded = true;
      wake();
    });
  function cpu(images) {
    // Software renderer for browsers without WebGL. Use the same ray/sphere intersection.
    const replacement = document.createElement("canvas");
    replacement.id = "earth";
    canvas.replaceWith(replacement);
    const ctx = replacement.getContext("2d");
    const tex = images.slice(0, 2).map((image) => {
      const buf = document.createElement("canvas");
      buf.width = 2048;
      buf.height = 1024;
      const c = buf.getContext("2d");
      c.drawImage(image, 0, 0, 2048, 1024);
      return c.getImageData(0, 0, 2048, 1024).data;
    });
    let renderTime = -100,
      old = "";
    fallback = () => {
      const key = [W, H, Math.round(lng * 16), Math.round(lat * 16), Math.round(zoom * 100)].join("-");
      if (old === key || (performance.now() - renderTime < 60 && !paused)) return;
      old = key;
      renderTime = performance.now();
      const s = min(1, 1160 / W),
        w = (replacement.width = Math.round(W * s)),
        h = (replacement.height = Math.round(H * s));
      const data = ctx.createImageData(w, h),
        out = data.data,
        lo = lng * deg,
        la = lat * deg,
        c = cos(la),
        a = sin(la);
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const u = (i / s - X) / R,
            v = (Y - j / s) / R,
            d = u * u + v * v,
            o = (j * w + i) * 4;
          if (d > 1.2) continue;
          if (d > 1) {
            out[o] = 100;
            out[o + 1] = 161;
            out[o + 2] = 254;
            out[o + 3] = 152 * Math.exp(-44 * (d - 1));
            continue;
          }
          const k = (F * (D - sqrt(1 - d))) / (F * F + d),
            x = u * k,
            y = v * k,
            z = D - F * k;
          const p =
            4 *
            (2048 * cap(Math.floor(512 - (Math.asin(cap(c * y + a * z, -1, 1)) * 1024) / PI), 0, 1023) +
              ((1024 + Math.floor(((lo + Math.atan2(x, z * c - a * y)) * 1024) / PI)) & 2047));
          const l = cap((-0.79 * x + 0.49 * y - 0.39 * z) * 3 + 0.55, 0, 1);
          for (let n = 0; n < 3; n++)
            out[o + n] =
              (tex[0]?.[p + n] || 10) * (0.12 + l * 0.68) +
              (tex[1]?.[p + n] || 10) * (1 - l) +
              [6, 14, 28][n] +
              d ** 9 * [46, 88, 153][n];
          out[o + 3] = 255;
        }
      ctx.putImageData(data, 0, 0);
    };
  }
})();
