/* =========================================================
   AR FSE FIRE PUMP — Logika aplikasi (router, halaman, interaksi)
   Tanpa framework: cukup buka melalui web server / Netlify.
   ========================================================= */
(function () {
  "use strict";

  const D = window.APP_DATA;
  const PUMPS = D.pumps;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // ASSET_MAP diisi oleh versi standalone (aset di-embed sebagai data URI)
  const asset = (p) => (window.ASSET_MAP && window.ASSET_MAP[p]) || p;
  const ic = (name, cls = "") => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const byId = (id) => PUMPS.find((p) => p.id === id);
  const field = (p, label) => (p.classification.find((r) => r[0] === label) || [, "-"])[1];
  const specOf = (p, label) => (p.specs.find((r) => r[0] === label) || [, "-"])[1];
  const GROUP = { "diesel-engine": "cadangan", "end-suction": "utama", "horizontal-split-case": "utama", "jockey-pump": "tekanan", "vertical-turbine": "utama" };
  const GROUP_LABEL = { utama: "Pompa Utama", cadangan: "Pompa Cadangan", tekanan: "Pemelihara Tekanan" };
  const totalHotspots = PUMPS.reduce((a, p) => a + p.hotspots.length, 0);

  /* ---------- Binding identitas aplikasi ---------- */
  $$("[data-bind]").forEach((el) => { const k = el.dataset.bind; if (D.app[k] != null) el.textContent = D.app[k]; });

  /* ---------- Toast ---------- */
  let toastT;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2600);
  }

  /* =========================================================
     SPLASH — memuat aset nyata (model 3D & gambar) sebelum dashboard
     ========================================================= */
  function runSplash() {
    const splash = $("#splash");
    let seen = false;
    try { seen = sessionStorage.getItem("arfse-splash") === "1"; } catch (e) {}
    if (seen && !/splash/.test(location.search)) { splash.remove(); return Promise.resolve(); }

    const files = [
      ...PUMPS.map((p) => ({ url: asset(p.model), label: "Memuat model 3D " + p.short })),
      ...PUMPS.map((p) => ({ url: asset(p.image), label: "Memuat gambar " + p.short })),
      { url: asset("assets/images/hero-diesel-fire-pump.webp"), label: "Menyiapkan dashboard" }
    ];
    const bar = $("#splashBar"), pct = $("#splashPct"), txt = $("#splashText");
    let done = 0;
    const tick = (label) => {
      done++; const v = Math.round((done / files.length) * 100);
      bar.style.width = v + "%"; pct.textContent = v + "%"; txt.textContent = label + "…";
    };
    const minTime = new Promise((r) => setTimeout(r, 1800));
    const loads = files.map((f) =>
      (f.url.startsWith("data:") ? Promise.resolve() : fetch(f.url).then((r) => r.blob()).catch(() => null)).then(() => tick(f.label))
    );
    return Promise.all([minTime, Promise.all(loads)]).then(() => {
      txt.textContent = "Siap"; pct.textContent = "100%"; bar.style.width = "100%";
      try { sessionStorage.setItem("arfse-splash", "1"); } catch (e) {}
      return new Promise((r) => setTimeout(() => { splash.classList.add("hide"); setTimeout(() => splash.remove(), 650); r(); }, 350));
    });
  }

  /* =========================================================
     SHARED UI PIECES
     ========================================================= */
  function pageHead(eyebrow, title, lead, right = "") {
    return `<div class="page-head"><div><span class="eyebrow">${eyebrow}</span><h1>${title}</h1>${lead ? `<p class="lead">${lead}</p>` : ""}</div>${right}</div>`;
  }
  function sectionHead(num, title, right = "") {
    return `<div class="section-head"><h2>${num ? `<span class="num">${num}</span>` : ""}${title}</h2>${right}</div>`;
  }
  const MODULES = [
    { route: "pengenalan", no: "01", title: "Pengenalan Fire Pump", icon: "book", desc: "Pengertian, fungsi, prinsip kerja, dan peran fire pump dalam sistem proteksi kebakaran." },
    { route: "jenis", no: "02", title: "Jenis Fire Pump", icon: "layers", desc: "Katalog lima jenis fire pump lengkap dengan klasifikasi, spesifikasi, dan model 3D." },
    { route: "komponen", no: "03", title: "Komponen Fire Pump", icon: "cog", desc: "Diagram ruang pompa, penampang pompa sentrifugal, dan komponen berlabel." },
    { route: "ar", no: "04", title: "Augmented Reality", icon: "scan", desc: "Tampilkan model 3D fire pump di ruangan nyata melalui kamera smartphone." }
  ];
  function pager(route) {
    const order = ["dashboard", ...MODULES.map((m) => m.route)];
    const names = { dashboard: "Dashboard" }; MODULES.forEach((m) => (names[m.route] = m.title));
    const i = order.indexOf(route);
    const prev = order[i - 1], next = order[i + 1];
    return `<nav class="pager">${prev ? `<a href="#/${prev}">${ic("back")}<span><small>Sebelumnya</small><b>${names[prev]}</b></span></a>` : ""}
      ${next ? `<a class="next" href="#/${next}"><span><small>Materi berikutnya</small><b>${names[next]}</b></span>${ic("next")}</a>` : ""}</nav>`;
  }

  /* ---------- Model viewer + hotspot ---------- */
  function viewerHTML(p, { ar = false, id = "mv", photo = true, autoRotate = false } = {}) {
    const hs = p.hotspots.map((h, i) =>
      `<button class="hotspot" slot="hotspot-${i}" data-i="${i}" data-position="${h.p}" data-normal="${h.nm}" aria-label="${esc(h.n)}">${i + 1}<span class="hs-label">${esc(h.n)}</span></button>`).join("");
    return `
      <model-viewer id="${id}" src="${asset(p.model)}" alt="Model 3D ${esc(p.name)}"
        camera-controls touch-action="pan-y" interaction-prompt="none" ${autoRotate ? "auto-rotate" : ""}
        camera-orbit="${p.orbit}" field-of-view="30deg" min-field-of-view="10deg" max-field-of-view="45deg"
        shadow-intensity="1" shadow-softness=".9" exposure="1.05" environment-image="neutral" tone-mapping="neutral"
        ${ar ? `ar ar-modes="webxr scene-viewer quick-look" ar-placement="floor" ar-scale="auto"` : ""}>
        ${hs}
        ${ar ? `<button slot="ar-button" class="btn btn-primary btn-lg ar-launch" style="position:absolute;left:50%;bottom:16px;transform:translateX(-50%)">${ic("camera")} TAMPILKAN DI RUANGAN</button>` : ""}
      </model-viewer>
      ${photo ? `<div class="photo"><img src="${asset(p.image)}" alt="Foto ${esc(p.name)}"></div>` : ""}
      <div class="viewer-load"><i></i></div>`;
  }

  function wireViewer(root, p, listEl) {
    const mv = $("model-viewer", root);
    const loadBar = $(".viewer-load i", root);
    if (!mv) return;
    mv.addEventListener("progress", (e) => {
      const v = e.detail.totalProgress; loadBar.style.width = v * 100 + "%";
      if (v >= 1) setTimeout(() => (loadBar.style.opacity = 0), 400);
    });
    const select = (i, focus) => {
      $$(".hotspot", root).forEach((h) => h.classList.toggle("on", +h.dataset.i === i));
      if (listEl) $$("li", listEl).forEach((li) => li.classList.toggle("on", +li.dataset.i === i));
      if (focus && p.hotspots[i]) {
        mv.cameraTarget = p.hotspots[i].p; mv.fieldOfView = "18deg";
      }
    };
    root.addEventListener("click", (e) => {
      const h = e.target.closest(".hotspot"); if (h) select(+h.dataset.i, true);
    });
    if (listEl) listEl.addEventListener("click", (e) => {
      const li = e.target.closest("li[data-i]"); if (!li) return;
      select(+li.dataset.i, true);
      if (window.innerWidth < 1100) mv.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    return {
      mv,
      reset() { mv.cameraTarget = "auto"; mv.cameraOrbit = p.orbit; mv.fieldOfView = "30deg"; select(-1); },
      select
    };
  }

  function viewerTools(scope) {
    return `<div class="viewer-tools">
      <button class="toggle on" data-act="labels">${ic("tag")} Label komponen</button>
      <button class="toggle" data-act="rotate">${ic("rotate")} Putar otomatis</button>
      <button class="toggle" data-act="reset">${ic("target")} Atur ulang kamera</button>
    </div>`;
  }
  function wireTools(card, ctl) {
    card.addEventListener("click", (e) => {
      const b = e.target.closest("[data-act]"); if (!b) return;
      const a = b.dataset.act;
      if (a === "labels") { b.classList.toggle("on"); card.classList.toggle("no-labels", !b.classList.contains("on")); }
      if (a === "rotate") { b.classList.toggle("on"); b.classList.contains("on") ? ctl.mv.setAttribute("auto-rotate", "") : ctl.mv.removeAttribute("auto-rotate"); }
      if (a === "reset") ctl.reset();
      if (a === "tab3d" || a === "tabphoto") {
        $$(".viewer-tabs [data-act^=tab]", card).forEach((t) => t.classList.toggle("active", t === b));
        $(".viewer-wrap", card).classList.toggle("show-photo", a === "tabphoto");
      }
    });
  }

  function compList(p) {
    return `<ul class="comp-list" id="compList">${p.hotspots.map((h, i) =>
      `<li data-i="${i}"><span class="no">${i + 1}</span><div><b>${esc(h.n)}</b><span>${esc(h.d)}</span></div></li>`).join("")}</ul>`;
  }

  /* ---------- Drawer info objek ---------- */
  function openDrawer(p) {
    $("#drawerCode").textContent = p.code + " · " + GROUP_LABEL[GROUP[p.id]];
    $("#drawerTitle").textContent = p.name;
    $("#drawerBody").innerHTML = `
      <img src="${asset(p.image)}" alt="" style="max-height:180px;margin:0 auto;object-fit:contain">
      <p class="muted small">${esc(p.description)}</p>
      <div><h4>Klasifikasi</h4><div class="card"><table class="tbl kv-tbl">${p.classification.map((r) => `<tr><th>${r[0]}</th><td>${r[1]}</td></tr>`).join("")}</table></div></div>
      <div><h4>Komponen berlabel (${p.hotspots.length})</h4><ul class="comp-list">${p.hotspots.map((h, i) => `<li><span class="no">${i + 1}</span><div><b>${esc(h.n)}</b><span>${esc(h.d)}</span></div></li>`).join("")}</ul></div>
      <a class="btn btn-dark btn-block" href="#/jenis/${p.id}" data-close>${ic("list")} Buka materi lengkap</a>`;
    const d = $("#drawer"); d.classList.add("open"); d.setAttribute("aria-hidden", "false");
  }
  function closeDrawer() { const d = $("#drawer"); d.classList.remove("open"); d.setAttribute("aria-hidden", "true"); }
  $("#drawer").addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeDrawer(); });

  /* =========================================================
     PAGES
     ========================================================= */
  const pages = {};

  /* ---------- A/B. DASHBOARD ---------- */
  pages.dashboard = () => ({
    crumbs: [],
    html: `
    <section class="card hero">
      <div class="hero-text">
        <span class="eyebrow">Selamat Datang</span>
        <h1>Pelajari Sistem <em>Fire Pump</em> secara Interaktif dengan Augmented Reality</h1>
        <p class="lead">AR FSE FIRE PUMP membantu Anda memahami jenis, komponen, dan prinsip kerja pompa pemadam kebakaran melalui materi visual, model 3D berlabel, dan tampilan AR di ruangan nyata.</p>
        <div class="hero-actions">
          <a class="btn btn-primary btn-lg" href="#/pengenalan">${ic("play")} MULAI PEMBELAJARAN</a>
          <a class="btn btn-outline btn-lg" href="#/ar">${ic("scan")} Mode AR</a>
        </div>
        <div class="hero-meta">
          <div><b>4 Modul</b>Materi terstruktur</div>
          <div><b>${PUMPS.length} Model 3D</b>Siap ditampilkan di AR</div>
          <div><b>NFPA 20 · SNI 03-6570</b>Rujukan standar</div>
        </div>
      </div>
      <div class="hero-visual">
        <div class="hero-badge"><span class="chip dark">${ic("cube")} Model 3D + AR</span></div>
        <img src="${asset("assets/images/hero-diesel-fire-pump.webp")}" alt="Instalasi Diesel Engine Fire Pump lengkap dengan panel kontrol dan tangki bahan bakar">
        <div class="hero-tag">${ic("fuel")}<div><b>Diesel Engine Fire Pump</b>Unit paket: mesin, pompa, panel, tangki BBM</div></div>
      </div>
    </section>

    <section class="section grid g-4">
      <div class="card stat"><span class="ico">${ic("layers")}</span><div><b>${PUMPS.length}</b><span>Jenis fire pump</span></div></div>
      <div class="card stat"><span class="ico">${ic("cube")}</span><div><b>${PUMPS.length}</b><span>Model 3D interaktif</span></div></div>
      <div class="card stat"><span class="ico">${ic("tag")}</span><div><b>${totalHotspots}</b><span>Komponen berlabel 3D</span></div></div>
      <div class="card stat"><span class="ico">${ic("pipe")}</span><div><b>${D.systemComponents.length}</b><span>Komponen sistem pompa</span></div></div>
    </section>

    <section class="section">
      ${sectionHead("", "Sekilas Sistem Fire Pump")}
      <div class="sys-brief">
        <div class="card card-pad">
          <h3>Jantung sistem proteksi kebakaran berbasis air</h3>
          <p class="muted small" style="margin-top:8px">Fire pump menaikkan tekanan dan debit air dari sumber air agar hidran dan sprinkler dapat menyemprotkan air sesuai kebutuhan desain. Pompa bekerja otomatis ketika tekanan di jaringan pipa turun akibat hidran dibuka atau sprinkler pecah.</p>
          <div class="flow-mini">
            <div class="node">${ic("droplet")}Tangki Air</div><span class="arr">${ic("chev-r")}</span>
            <div class="node hl">${ic("gauge")}Fire Pump</div><span class="arr">${ic("chev-r")}</span>
            <div class="node">${ic("pipe")}Jaringan Pipa</div><span class="arr">${ic("chev-r")}</span>
            <div class="node">${ic("building")}Hidran / Sprinkler</div>
          </div>
        </div>
        <div class="card card-pad">
          <h3>Urutan kerja berdasarkan tekanan</h3>
          <p class="muted small" style="margin-top:8px">Contoh setelan: pompa menyala bertahap saat tekanan pipa turun.</p>
          <div class="seq" style="margin-top:14px">${D.pressureSequence.map((s) => `<div class="seq-row ${s.who}"><span>${s.label}</span><div class="bar"><i data-w="${s.bar * 10}"></i></div><b>${s.bar.toFixed(1)} bar</b></div>`).join("")}</div>
        </div>
      </div>
    </section>

    <section class="section">
      ${sectionHead("", "Ringkasan Materi Pembelajaran", `<a class="btn btn-ghost btn-sm" href="#/pengenalan">Mulai dari Modul 01 ${ic("next", "ic-sm")}</a>`)}
      <div class="grid g-4">${MODULES.map((m) => `
        <a class="card info-card module-card" href="#/${m.route}">
          <span class="mod-no">${m.no}</span>
          <span class="ico ${m.route === "ar" ? "red" : ""}">${ic(m.icon)}</span>
          <h3>${m.title}</h3><p>${m.desc}</p>
          <span class="go">Buka modul ${ic("next")}</span>
        </a>`).join("")}</div>
    </section>

    <section class="section">
      ${sectionHead("", "Katalog Fire Pump", `<a class="btn btn-ghost btn-sm" href="#/jenis">Lihat semua ${ic("next", "ic-sm")}</a>`)}
      <div class="thumb-strip">${PUMPS.map((p) => `
        <a class="card thumb" href="#/jenis/${p.id}"><div class="ph"><img src="${asset(p.image)}" alt="${esc(p.name)}" loading="lazy"></div>
        <span class="code-tag" style="align-self:flex-start">${p.code}</span><b>${p.name}</b></a>`).join("")}</div>
    </section>`,
    after() { animateBars(); }
  });

  function animateBars() { requestAnimationFrame(() => setTimeout(() => $$(".seq .bar i").forEach((i) => (i.style.width = i.dataset.w + "%")), 120)); }

  /* ---------- C. PENGENALAN ---------- */
  pages.pengenalan = () => ({
    crumbs: [["Pengenalan Fire Pump"]],
    html: `
    ${pageHead("Modul 01", "Pengenalan Fire Pump", "Memahami apa itu fire pump, untuk apa digunakan, bagaimana cara kerjanya, dan di mana posisinya dalam sistem proteksi kebakaran gedung.")}

    <section class="intro-split">
      <div class="card card-pad p-text">
        ${sectionHead("1", "Pengertian Fire Pump")}
        <div class="def-quote">Fire pump adalah pompa yang dipasang tetap dan dikhususkan untuk menyuplai air bertekanan ke sistem proteksi kebakaran, seperti hidran dan sprinkler.</div>
        <p>Air dari tangki atau sumber air umumnya tidak memiliki tekanan yang cukup untuk menjangkau lantai atas gedung atau titik hidran terjauh. Fire pump menaikkan tekanan tersebut hingga sesuai kebutuhan desain sistem.</p>
        <p>Instalasi fire pump di Indonesia mengacu pada <b>SNI 03-6570-2001</b> tentang instalasi pompa yang dipasang tetap untuk proteksi kebakaran, yang selaras dengan standar internasional <b>NFPA 20</b>.</p>
      </div>
      <div class="card intro-visual">
        <img src="${asset(byId("horizontal-split-case").image)}" alt="Horizontal Split Case Fire Pump">
      </div>
    </section>

    <section class="section">
      ${sectionHead("2", "Fungsi Fire Pump")}
      <div class="grid g-4">
        ${[
          ["gauge", "Menaikkan tekanan air", "Memberikan tekanan yang cukup agar air mencapai titik hidran dan sprinkler terjauh atau tertinggi."],
          ["droplet", "Menyediakan debit air", "Mengalirkan volume air sesuai kebutuhan pemadaman selama durasi yang dipersyaratkan."],
          ["zap", "Bekerja otomatis", "Menyala sendiri ketika tekanan pipa turun, tanpa menunggu operator datang ke ruang pompa."],
          ["shield", "Menjamin keandalan", "Kombinasi pompa elektrik, diesel, dan jockey menjaga sistem tetap siap dalam berbagai kondisi."]
        ].map(([i, t, d]) => `<div class="card info-card hoverable"><span class="ico red">${ic(i)}</span><h3>${t}</h3><p>${d}</p></div>`).join("")}
      </div>
    </section>

    <section class="section">
      ${sectionHead("3", "Prinsip Kerja Fire Pump")}
      <div class="grid g-2">
        <div class="card card-pad">
          <h3 style="margin-bottom:16px">Prinsip pompa sentrifugal</h3>
          <ol class="steps">
            <li><b>Air masuk ke mata impeler.</b> Air dari tangki mengalir melalui pipa hisap menuju bagian tengah impeler.</li>
            <li><b>Impeler berputar.</b> Penggerak (motor listrik atau mesin diesel) memutar impeler dengan kecepatan tinggi.</li>
            <li><b>Gaya sentrifugal.</b> Sudu impeler melempar air ke arah luar sehingga kecepatan air meningkat.</li>
            <li><b>Kecepatan menjadi tekanan.</b> Casing (volute) memperlambat aliran secara bertahap sehingga energi kecepatan berubah menjadi tekanan.</li>
            <li><b>Air keluar bertekanan.</b> Air keluar melalui pipa discharge menuju jaringan hidran dan sprinkler.</li>
          </ol>
        </div>
        <div class="card card-pad">
          <h3>Urutan kerja otomatis</h3>
          <p class="muted small" style="margin:6px 0 16px">Setiap pompa memiliki setelan tekanan start yang berbeda sehingga menyala bertahap (nilai contoh).</p>
          <div class="seq">${D.pressureSequence.map((s) => `<div class="seq-row ${s.who}"><span>${s.label}</span><div class="bar"><i data-w="${s.bar * 10}"></i></div><b>${s.bar.toFixed(1)} bar</b></div>`).join("")}</div>
          <div class="note" style="margin-top:18px">${ic("info")}<span>Kebocoran kecil cukup ditangani jockey pump. Jika tekanan terus turun karena hidran dibuka, pompa elektrik menyala, lalu pompa diesel bila tekanan masih belum terpenuhi. Menurut NFPA 20, pompa utama umumnya dimatikan secara manual oleh petugas.</span></div>
        </div>
      </div>
    </section>

    <section class="section">
      ${sectionHead("4", "Peran Fire Pump dalam Sistem Proteksi Kebakaran")}
      <div class="flow">
        <div class="node"><div class="ico">${ic("droplet")}</div><b>Sumber Air</b><span>Tangki, reservoir, atau sumur</span></div>
        <span class="arr">${ic("next")}</span>
        <div class="node hl"><div class="ico">${ic("gauge")}</div><b>Ruang Pompa</b><span>Pompa elektrik, diesel, jockey &amp; panel</span></div>
        <span class="arr">${ic("next")}</span>
        <div class="node"><div class="ico">${ic("pipe")}</div><b>Jaringan Pipa</b><span>Header, riser, dan katup</span></div>
        <span class="arr">${ic("next")}</span>
        <div class="node"><div class="ico">${ic("building")}</div><b>Titik Pemadaman</b><span>Hidran gedung, hidran halaman, sprinkler</span></div>
      </div>
      <div class="grid g-3" style="margin-top:20px">
        <div class="card info-card"><h3>Sistem aktif</h3><p>Fire pump termasuk sistem proteksi aktif: bekerja ketika ada kebutuhan air pemadaman, berbeda dengan proteksi pasif seperti dinding tahan api.</p></div>
        <div class="card info-card"><h3>Terintegrasi dengan alarm</h3><p>Panel fire pump mengirim sinyal status (pompa berjalan, gangguan daya, gagal start) ke panel alarm kebakaran gedung.</p></div>
        <div class="card info-card"><h3>Diuji berkala</h3><p>Pompa diuji jalan secara rutin dan diuji kinerja melalui test header untuk memastikan debit dan tekanan masih sesuai.</p></div>
      </div>
    </section>
    ${pager("pengenalan")}`,
    after() { animateBars(); }
  });

  /* ---------- D. KATALOG ---------- */
  pages.jenis = () => ({
    crumbs: [["Jenis Fire Pump"]],
    html: `
    ${pageHead("Modul 02", "Katalog Jenis Fire Pump", "Lima jenis fire pump yang umum digunakan pada sistem proteksi kebakaran. Pilih salah satu untuk melihat detail, model 3D, dan komponennya.",
      `<div class="filters" id="filters">
        <button class="filter active" data-f="all">Semua (${PUMPS.length})</button>
        ${Object.entries(GROUP_LABEL).map(([k, v]) => `<button class="filter" data-f="${k}">${v}</button>`).join("")}
      </div>`)}
    <div class="catalog" id="catalog">${PUMPS.map((p) => `
      <article class="card p-card" data-g="${GROUP[p.id]}">
        <div class="ph"><span class="code-tag">${p.code}</span><span class="chip">${GROUP_LABEL[GROUP[p.id]]}</span>
          <img src="${asset(p.image)}" alt="${esc(p.name)}" loading="lazy"></div>
        <div class="body">
          <h3>${p.name}</h3>
          <p class="desc">${esc(p.tagline)}</p>
          <dl class="kv"><dt>Fungsi</dt><dd>${esc(p.fungsi)}</dd></dl>
          <dl class="kv"><dt>Karakteristik</dt><dd class="chips">${p.karakteristik.map((k) => `<span class="chip">${esc(k)}</span>`).join("")}</dd></dl>
          <div class="actions">
            <a class="btn btn-primary" href="#/jenis/${p.id}">LIHAT DETAIL ${ic("next", "ic-sm")}</a>
            <a class="btn btn-outline" href="#/ar/${p.id}" title="Lihat di AR" aria-label="Lihat ${esc(p.name)} di AR">${ic("scan")}</a>
          </div>
        </div>
      </article>`).join("")}</div>

    <section class="section">
      ${sectionHead("", "Perbandingan Singkat")}
      <div class="card table-wrap">
        <table class="tbl">
          <thead><tr><th>Kode</th><th>Jenis</th><th>Fungsi</th><th>Penggerak</th><th>Arah poros</th><th>Kapasitas umum</th></tr></thead>
          <tbody>${PUMPS.map((p) => `<tr><td><span class="code-tag">${p.code}</span></td><th><a href="#/jenis/${p.id}">${p.name}</a></th><td>${field(p, "Fungsi")}</td><td>${field(p, "Penggerak")}</td><td>${field(p, "Arah poros")}</td><td>${specOf(p, "Kapasitas umum")}</td></tr>`).join("")}</tbody>
        </table>
      </div>
    </section>
    ${pager("jenis")}`,
    after(view) {
      $("#filters", view).addEventListener("click", (e) => {
        const b = e.target.closest(".filter"); if (!b) return;
        $$(".filter", view).forEach((f) => f.classList.toggle("active", f === b));
        $$(".p-card", view).forEach((c) => (c.style.display = b.dataset.f === "all" || c.dataset.g === b.dataset.f ? "" : "none"));
      });
    }
  });

  /* ---------- D2. DETAIL ---------- */
  pages.detail = (id) => {
    const p = byId(id); if (!p) return null;
    const i = PUMPS.indexOf(p), prev = PUMPS[i - 1], next = PUMPS[i + 1];
    return {
      crumbs: [["Jenis Fire Pump", "#/jenis"], [p.name]],
      html: `
      <div class="detail-head">
        <div>
          <div style="display:flex;gap:8px;align-items:center"><span class="code-tag">${p.code}</span><span class="chip red">${GROUP_LABEL[GROUP[p.id]]}</span></div>
          <h1>${p.name}</h1>
          <p class="lead" style="font-size:var(--fs-base)">${esc(p.tagline)}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <a class="btn btn-outline" href="#/jenis">${ic("back")} Katalog</a>
          <a class="btn btn-primary" href="#/ar/${p.id}">${ic("scan")} Lihat di AR</a>
        </div>
      </div>

      <div class="detail-grid">
        <div class="card viewer-card" id="viewerCard">
          <div class="viewer-tabs">
            <button class="active" data-act="tab3d">${ic("cube")} Model 3D</button>
            <button data-act="tabphoto">${ic("image")} Foto</button>
          </div>
          <div class="viewer-wrap">${viewerHTML(p)}
            <span class="viewer-hint">${ic("hand", "ic-sm")} Geser untuk memutar · cubit/scroll untuk zoom</span>
            <span class="viewer-size">Ukuran ${p.size}</span>
          </div>
          ${viewerTools()}
        </div>
        <div class="grid" style="gap:20px">
          <div class="card"><div class="card-pad" style="padding-bottom:8px"><h3>Klasifikasi</h3></div>
            <table class="tbl kv-tbl">${p.classification.map((r) => `<tr><th>${r[0]}</th><td>${r[1]}</td></tr>`).join("")}</table></div>
          <div class="card"><div class="card-pad" style="padding-bottom:8px"><h3>Spesifikasi Umum</h3></div>
            <table class="tbl kv-tbl">${p.specs.map((r) => `<tr><th>${r[0]}</th><td>${r[1]}</td></tr>`).join("")}</table></div>
        </div>
      </div>

      <section class="section grid g-2">
        <div class="card card-pad">
          <h3 style="margin-bottom:10px">Pengertian</h3>
          <p class="muted">${esc(p.description)}</p>
          <h3 style="margin:22px 0 14px">Prinsip Kerja</h3>
          <ol class="steps">${p.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
        </div>
        <div class="card card-pad">
          <h3 style="margin-bottom:12px">Komponen Utama <span class="chip" style="margin-left:6px">${p.hotspots.length} label</span></h3>
          <p class="muted small" style="margin-bottom:12px">Klik komponen untuk menyorotnya pada model 3D.</p>
          ${compList(p)}
        </div>
      </section>

      <section class="section grid g-3">
        <div class="card card-pad"><h3 style="margin-bottom:12px">Kelebihan</h3><ul class="pc-list plus">${p.pros.map((t) => `<li>${ic("check")}${esc(t)}</li>`).join("")}</ul></div>
        <div class="card card-pad"><h3 style="margin-bottom:12px">Kekurangan</h3><ul class="pc-list minus">${p.cons.map((t) => `<li>${ic("x")}${esc(t)}</li>`).join("")}</ul></div>
        <div class="card card-pad"><h3 style="margin-bottom:12px">Contoh Penerapan</h3><ul class="pc-list">${p.uses.map((t) => `<li>${ic("building")}${esc(t)}</li>`).join("")}</ul></div>
      </section>

      <nav class="pager">
        ${prev ? `<a href="#/jenis/${prev.id}">${ic("back")}<span><small>${prev.code}</small><b>${prev.name}</b></span></a>` : `<a href="#/jenis">${ic("back")}<span><small>Kembali</small><b>Katalog Jenis Fire Pump</b></span></a>`}
        ${next ? `<a class="next" href="#/jenis/${next.id}"><span><small>${next.code}</small><b>${next.name}</b></span>${ic("next")}</a>` : `<a class="next" href="#/komponen"><span><small>Materi berikutnya</small><b>Komponen Fire Pump</b></span>${ic("next")}</a>`}
      </nav>`,
      after(view) {
        const card = $("#viewerCard", view);
        const ctl = wireViewer(card, p, $("#compList", view));
        wireTools(card, ctl);
      }
    };
  };

  /* ---------- E. KOMPONEN ---------- */
  function systemDiagram() {
    // Diagram skematik ruang pompa (SVG), nomor label = urutan D.systemComponents
    const L = (n, x, y, tx, ty) => `<g class="dg-label" data-i="${n - 1}"><line x1="${tx}" y1="${ty}" x2="${x}" y2="${y}" stroke="#25292D" stroke-width="1.4" stroke-dasharray="3 3"/><circle cx="${x}" cy="${y}" r="14"/><text x="${x}" y="${y + 4.5}" text-anchor="middle">${n}</text></g>`;
    const pumpSym = (x, y, motorW, label, motorFill) => `
      <rect x="${x - motorW - 18}" y="${y - 20}" width="${motorW}" height="40" rx="6" fill="${motorFill}"/>
      <rect x="${x - 20}" y="${y - 4}" width="8" height="8" fill="#41474D"/>
      <circle cx="${x + 6}" cy="${y}" r="24" fill="#C62828" stroke="#9F1D24" stroke-width="3"/>
      <circle cx="${x + 6}" cy="${y}" r="7" fill="#fff"/>
      <text x="${x - motorW / 2 - 18}" y="${y + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff" font-family="Inter,sans-serif">${label}</text>`;
    const valve = (x, y, rot = 0) => `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M-11 -8 L11 8 L11 -8 L-11 8 Z" fill="#fff" stroke="#25292D" stroke-width="2"/></g>`;
    const check = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-8 -11 L8 -11 L0 4 Z" fill="#25292D"/><line x1="-9" y1="6" x2="9" y2="6" stroke="#25292D" stroke-width="2.5"/></g>`;
    const gauge = (x, y) => `<g><line x1="${x}" y1="${y}" x2="${x + 22}" y2="${y}" stroke="#25292D" stroke-width="2"/><circle cx="${x + 32}" cy="${y}" r="10" fill="#fff" stroke="#25292D" stroke-width="2"/><line x1="${x + 32}" y1="${y}" x2="${x + 37}" y2="${y - 5}" stroke="#C62828" stroke-width="2"/></g>`;
    return `<svg viewBox="0 0 1100 520" role="img" aria-label="Diagram skematik ruang pompa kebakaran">
      <defs><pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="#C9CED3" stroke-width="2"/></pattern></defs>
      <rect x="0" y="0" width="1100" height="520" fill="#FAFBFC"/>
      <text x="20" y="28" font-family="Barlow,sans-serif" font-weight="700" font-size="14" fill="#5B636B" letter-spacing="1.5">SKEMATIK RUANG POMPA KEBAKARAN</text>
      <!-- legend -->
      <g font-family="Inter,sans-serif" font-size="11" fill="#5B636B">
        <line x1="780" y1="24" x2="810" y2="24" stroke="#8A9198" stroke-width="6"/><text x="818" y="28">Pipa hisap</text>
        <line x1="900" y1="24" x2="930" y2="24" stroke="#C62828" stroke-width="6"/><text x="938" y="28">Pipa bertekanan</text>
      </g>
      <!-- tangki -->
      <rect x="40" y="150" width="150" height="250" rx="8" fill="#fff" stroke="#41474D" stroke-width="3"/>
      <rect x="43" y="215" width="144" height="182" rx="4" fill="#D9E3EA"/>
      <path d="M43 215 q18 -8 36 0 t36 0 t36 0 t36 0" fill="none" stroke="#9FB3C2" stroke-width="2"/>
      <text x="115" y="300" text-anchor="middle" font-family="Barlow,sans-serif" font-weight="700" font-size="15" fill="#41474D">TANGKI AIR</text>
      <!-- pipa hisap -->
      <path d="M190 380 H770" stroke="#8A9198" stroke-width="8" fill="none"/>
      <path d="M330 380 V320 M550 380 V320 M720 380 V330" stroke="#8A9198" stroke-width="8" fill="none"/>
      ${valve(240, 380)}
      <!-- pompa -->
      ${pumpSym(330, 300, 90, "MOTOR", "#41474D")}
      ${pumpSym(550, 300, 120, "DIESEL", "#25292D")}
      <g transform="translate(720 305) scale(.72)">${pumpSym(0, 0, 60, "JP", "#41474D")}</g>
      <!-- discharge -->
      <path d="M336 276 V150 M556 276 V150 M724 287 V150" stroke="#C62828" stroke-width="8" fill="none"/>
      <path d="M330 150 H1010" stroke="#C62828" stroke-width="10" fill="none"/>
      ${check(336, 230)} ${check(556, 230)} ${check(724, 235)}
      ${gauge(336, 200)} ${gauge(556, 200)}
      <!-- relief valve & return -->
      <path d="M470 150 V80 H115 V150" stroke="#C62828" stroke-width="5" fill="none" stroke-dasharray="10 5"/>
      <g transform="translate(470 110)"><rect x="-11" y="-14" width="22" height="28" rx="3" fill="#fff" stroke="#25292D" stroke-width="2"/><path d="M-6 6 L0 -6 L6 6" fill="none" stroke="#C62828" stroke-width="2.5"/></g>
      <!-- test header -->
      <path d="M880 150 V290" stroke="#C62828" stroke-width="7" fill="none"/>
      <rect x="866" y="190" width="28" height="22" rx="4" fill="#fff" stroke="#25292D" stroke-width="2"/><text x="880" y="205" text-anchor="middle" font-size="9" font-weight="700" font-family="Inter,sans-serif" fill="#25292D">FM</text>
      <path d="M862 270 H898 M862 290 H898" stroke="#25292D" stroke-width="3"/>
      <circle cx="858" cy="270" r="6" fill="#fff" stroke="#25292D" stroke-width="2"/><circle cx="902" cy="270" r="6" fill="#fff" stroke="#25292D" stroke-width="2"/>
      <circle cx="858" cy="290" r="6" fill="#fff" stroke="#25292D" stroke-width="2"/><circle cx="902" cy="290" r="6" fill="#fff" stroke="#25292D" stroke-width="2"/>
      <!-- riser ke gedung -->
      <path d="M1010 150 V70" stroke="#C62828" stroke-width="10" fill="none"/>
      <rect x="950" y="40" width="130" height="34" rx="6" fill="#25292D"/>
      <text x="1015" y="61" text-anchor="middle" font-size="11" font-weight="700" font-family="Inter,sans-serif" fill="#fff">KE HIDRAN &amp; SPRINKLER</text>
      <!-- controller -->
      <g font-family="Inter,sans-serif" font-size="10" font-weight="700" fill="#fff">
        <rect x="240" y="430" width="70" height="52" rx="5" fill="#41474D"/><text x="275" y="460" text-anchor="middle">PANEL</text>
        <rect x="470" y="430" width="70" height="52" rx="5" fill="#41474D"/><text x="505" y="460" text-anchor="middle">PANEL</text>
        <rect x="660" y="430" width="70" height="52" rx="5" fill="#41474D"/><text x="695" y="460" text-anchor="middle">PANEL</text>
      </g>
      <path d="M275 430 V330 M505 430 V330 M695 430 V330" stroke="#5B636B" stroke-width="1.5" stroke-dasharray="4 4" fill="none"/>
      <path d="M310 456 H420 V160 M540 456 H620 V160 M730 456 H790 V160" stroke="#5B636B" stroke-width="1.5" stroke-dasharray="2 4" fill="none"/>
      <text x="800" y="470" font-family="Inter,sans-serif" font-size="11" fill="#5B636B">- - - kabel kontrol / sensing line</text>
      <!-- labels -->
      ${L(1, 115, 128, 115, 150)}
      ${L(2, 240, 345, 240, 372)}
      ${L(3, 250, 252, 280, 284)}
      ${L(4, 470, 252, 490, 282)}
      ${L(5, 690, 256, 705, 290)}
      ${L(6, 275, 505, 275, 482)}
      ${L(7, 300, 230, 328, 230)}
      ${L(8, 400, 182, 378, 198)}
      ${L(9, 505, 110, 482, 110)}
      ${L(10, 935, 240, 900, 240)}
      ${L(11, 960, 185, 960, 154)}
      ${L(12, 1060, 108, 1030, 74)}
    </svg>`;
  }

  function pumpSection() {
    const L = (n, x, y, tx, ty) => `<g class="dg-label" data-i="${n - 1}"><line x1="${tx}" y1="${ty}" x2="${x}" y2="${y}" stroke="#25292D" stroke-width="1.4"/><circle cx="${tx}" cy="${ty}" r="3" fill="#25292D"/><circle cx="${x}" cy="${y}" r="14"/><text x="${x}" y="${y + 4.5}" text-anchor="middle">${n}</text></g>`;
    return `<svg viewBox="0 0 920 490" role="img" aria-label="Gambar teknis penampang pompa sentrifugal end suction">
      <defs>
        <pattern id="hatch2" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="7" stroke="#8A9198" stroke-width="1.6"/></pattern>
        <marker id="ah" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8 Z" fill="#3F6E99"/></marker>
      </defs>
      <rect width="920" height="490" fill="#FAFBFC"/>
      <text x="20" y="28" font-family="Barlow,sans-serif" font-weight="700" font-size="14" fill="#5B636B" letter-spacing="1.5">PENAMPANG POMPA SENTRIFUGAL (END SUCTION)</text>
      <g transform="translate(0 50)">
      <!-- suction pipe -->
      <rect x="40" y="186" width="140" height="88" fill="url(#hatch2)" stroke="#41474D" stroke-width="2"/>
      <rect x="40" y="200" width="140" height="60" fill="#EAF1F7"/>
      <rect x="34" y="176" width="10" height="108" fill="#41474D"/>
      <path d="M60 230 H160" stroke="#3F6E99" stroke-width="4" marker-end="url(#ah)"/>
      <!-- casing / volute -->
      <path d="M180 130 C180 80 220 64 250 64 L300 64 C330 64 340 90 340 120 L340 340 C340 372 318 392 288 392 L232 392 C202 392 180 372 180 340 Z" fill="url(#hatch2)" stroke="#41474D" stroke-width="2.5"/>
      <path d="M196 150 C196 108 222 86 250 86 L292 86 C314 86 322 104 322 128 L322 330 C322 356 306 372 284 372 L236 372 C212 372 196 356 196 330 Z" fill="#EAF1F7"/>
      <!-- discharge nozzle -->
      <rect x="226" y="36" width="80" height="54" fill="url(#hatch2)" stroke="#41474D" stroke-width="2"/>
      <rect x="240" y="36" width="52" height="54" fill="#EAF1F7"/>
      <rect x="216" y="28" width="100" height="10" fill="#41474D"/>
      <path d="M266 110 V48" stroke="#3F6E99" stroke-width="4" marker-end="url(#ah)"/>
      <!-- impeller -->
      <path d="M228 230 C228 168 246 124 262 104 L292 104 L292 356 L262 356 C246 336 228 292 228 230 Z" fill="#F6D9DA" stroke="#C62828" stroke-width="3"/>
      <path d="M244 230 C246 180 258 140 272 118 M244 230 C246 280 258 320 272 342" stroke="#C62828" stroke-width="2" fill="none"/>
      <rect x="276" y="200" width="20" height="60" fill="#C62828"/>
      <!-- shaft -->
      <rect x="286" y="221" width="470" height="18" fill="#8A9198" stroke="#41474D" stroke-width="1.5"/>
      <!-- seal -->
      <rect x="340" y="196" width="34" height="22" fill="#25292D"/><rect x="340" y="242" width="34" height="22" fill="#25292D"/>
      <path d="M344 200 h26 M344 206 h26 M344 212 h26 M344 246 h26 M344 252 h26 M344 258 h26" stroke="#8A9198" stroke-width="1.2"/>
      <!-- bearing housing -->
      <rect x="400" y="176" width="170" height="108" rx="10" fill="#E9ECEF" stroke="#41474D" stroke-width="2.5"/>
      ${[425, 525].map((x) => `<rect x="${x}" y="201" width="22" height="20" fill="#fff" stroke="#25292D" stroke-width="2"/><circle cx="${x + 11}" cy="211" r="6" fill="#41474D"/><rect x="${x}" y="239" width="22" height="20" fill="#fff" stroke="#25292D" stroke-width="2"/><circle cx="${x + 11}" cy="249" r="6" fill="#41474D"/>`).join("")}
      <!-- coupling -->
      <rect x="606" y="196" width="36" height="68" rx="4" fill="#41474D"/><rect x="646" y="196" width="36" height="68" rx="4" fill="#5B636B"/>
      <!-- motor -->
      <rect x="712" y="140" width="180" height="180" rx="14" fill="#41474D"/>
      ${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => `<line x1="${730 + k * 20}" y1="152" x2="${730 + k * 20}" y2="308" stroke="#5B636B" stroke-width="5"/>`).join("")}
      <rect x="760" y="210" width="84" height="38" rx="6" fill="#25292D"/>
      <text x="802" y="234" text-anchor="middle" font-family="Inter,sans-serif" font-size="12" font-weight="700" fill="#fff">MOTOR</text>
      <text x="110" y="318" text-anchor="middle" font-family="Inter,sans-serif" font-size="11" fill="#3F6E99" font-weight="600">Air masuk</text>
      <text x="350" y="52" font-family="Inter,sans-serif" font-size="11" fill="#3F6E99" font-weight="600">Air keluar bertekanan</text>
      <!-- labels: urutan sesuai D.pumpParts -->
      ${L(1, 200, 418, 250, 300)}
      ${L(2, 150, 96, 192, 120)}
      ${L(3, 590, 140, 590, 228)}
      ${L(4, 357, 150, 357, 196)}
      ${L(5, 485, 330, 485, 284)}
      ${L(6, 644, 312, 644, 264)}
      ${L(7, 110, 150, 110, 186)}
      ${L(8, 360, 90, 306, 70)}
      </g>
    </svg>`;
  }

  pages.komponen = (sel) => {
    const p = byId(sel) || PUMPS[2];
    return {
      crumbs: [["Komponen Fire Pump"]],
      html: `
      ${pageHead("Modul 03", "Komponen Fire Pump", "Kenali komponen sistem fire pump, mulai dari tangki air sampai titik pemadaman, bagian dalam pompa sentrifugal, dan komponen pada setiap model 3D.")}

      <section class="card diagram-card">
        <div class="card-pad" style="padding-bottom:0">${sectionHead("A", "Diagram Sistem Ruang Pompa", `<span class="muted small">Klik nomor pada diagram atau daftar</span>`)}</div>
        <div class="diagram-wrap" id="dgSys">${systemDiagram()}</div>
        <div class="diagram-legend"><ul class="comp-list comp-cols" id="sysList">${D.systemComponents.map((c, i) =>
          `<li data-i="${i}"><span class="no">${i + 1}</span><div><span class="cat">${c.cat}</span><b>${c.n}</b><span>${c.d}</span></div></li>`).join("")}</ul></div>
      </section>

      <section class="section card diagram-card">
        <div class="card-pad" style="padding-bottom:0">${sectionHead("B", "Gambar Teknis: Penampang Pompa Sentrifugal")}</div>
        <div class="diagram-wrap" id="dgPump">${pumpSection()}</div>
        <div class="diagram-legend"><ul class="comp-list comp-cols" id="partList">${D.pumpParts.map((c, i) =>
          `<li data-i="${i}"><span class="no">${i + 1}</span><div><b>${c.n}</b><span>${c.d}</span></div></li>`).join("")}</ul></div>
      </section>

      <section class="section">
        ${sectionHead("C", "Eksplorasi Komponen pada Model 3D")}
        <div class="picker" id="picker">${PUMPS.map((q) => `<button class="filter ${q.id === p.id ? "active" : ""}" data-id="${q.id}">${q.code} · ${q.short}</button>`).join("")}</div>
        <div class="detail-grid">
          <div class="card viewer-card" id="viewerCard">
            <div class="viewer-wrap">${viewerHTML(p, { photo: false })}
              <span class="viewer-hint">${ic("tag", "ic-sm")} Klik nomor untuk nama komponen</span>
            </div>
            ${viewerTools()}
          </div>
          <div class="card card-pad">
            <h3 style="margin-bottom:4px">${p.name}</h3>
            <p class="muted small" style="margin-bottom:14px">${p.hotspots.length} komponen berlabel</p>
            ${compList(p)}
          </div>
        </div>
      </section>
      ${pager("komponen")}`,
      after(view) {
        const link = (dgSel, listSel) => {
          const dg = $(dgSel, view), list = $(listSel, view);
          const sel = (i) => {
            $$(".dg-label", dg).forEach((g) => g.classList.toggle("on", +g.dataset.i === i));
            $$("li", list).forEach((li) => li.classList.toggle("on", +li.dataset.i === i));
          };
          dg.addEventListener("click", (e) => {
            const g = e.target.closest(".dg-label"); if (!g) return;
            sel(+g.dataset.i);
            const li = $(`li[data-i="${g.dataset.i}"]`, list); li && li.scrollIntoView({ behavior: "smooth", block: "nearest" });
          });
          list.addEventListener("click", (e) => { const li = e.target.closest("li"); if (li) sel(+li.dataset.i); });
        };
        link("#dgSys", "#sysList"); link("#dgPump", "#partList");
        const card = $("#viewerCard", view);
        const ctl = wireViewer(card, p, $("#compList", view));
        wireTools(card, ctl);
        $("#picker", view).addEventListener("click", (e) => {
          const b = e.target.closest("[data-id]"); if (!b) return;
          const y = window.scrollY;
          render("komponen", b.dataset.id, { keepScroll: y });
        });
      }
    };
  };

  /* ---------- F. AUGMENTED REALITY ---------- */
  pages.ar = (sel) => {
    const p = byId(sel) || PUMPS[0];
    return {
      crumbs: sel ? [["Augmented Reality", "#/ar"], [p.name]] : [["Augmented Reality"]],
      html: `
      ${pageHead("Modul 04", "Augmented Reality", "Pilih marker fire pump, tunggu objek siap, lalu tekan <b>Tampilkan di Ruangan</b> untuk menempatkan model 3D di lantai melalui kamera smartphone.")}
      <div class="ar-layout">
        <div>
          <div class="ar-stage" id="arStage">
            ${viewerHTML(p, { ar: true, id: "arViewer", photo: false })}
            <div class="reticle" aria-hidden="true"><i></i><i></i><i></i><i></i><span class="scanline"></span></div>
            <div class="ar-top">
              <span class="ar-pill busy" id="arPill"><span class="dot"></span><span id="arPillText">Memuat model 3D…</span></span>
              <span class="ar-pill"><span class="code-tag" style="background:#C62828">${p.code}</span><span class="nm">${p.short}</span></span>
            </div>
            <div class="ar-bottom">
              <button class="btn btn-ghost btn-sm" id="arBack">${ic("back")} Kembali</button>
              <button class="btn btn-ghost btn-sm" id="arInfo">${ic("info")} Info Objek</button>
            </div>
          </div>
          <div class="note warn" id="arUnsupported" style="margin-top:12px;display:none">${ic("alert")}<span><b>Perangkat ini tidak mendukung AR.</b> Model tetap bisa diputar dan di-zoom. Untuk AR, buka halaman ini di smartphone Android (Chrome + Google Play Services for AR) atau iPhone/iPad (Safari).</span></div>
        </div>

        <div class="ar-panel">
          <div class="card card-pad">
            <h3 style="margin-bottom:12px">Pilih Marker / Objek</h3>
            <div class="marker-list" id="markerList">${PUMPS.map((q) => `
              <button class="marker-opt ${q.id === p.id ? "on" : ""}" data-id="${q.id}">
                <img src="${asset(q.image)}" alt=""><span><small>${q.code}</small><b>${q.name}</b></span></button>`).join("")}</div>
          </div>
          <div class="card card-pad">
            <h3 style="margin-bottom:14px">Status Pemindaian</h3>
            <ul class="status-list" id="statusList">
              <li data-s="load" class="active"><span class="st">${ic("check")}</span><span>Memuat model 3D<small id="stLoad">0%</small></span></li>
              <li data-s="support"><span class="st">${ic("check")}</span><span>Memeriksa dukungan AR perangkat<small id="stSupport">Menunggu model</small></span></li>
              <li data-s="scan"><span class="st">${ic("check")}</span><span>Memindai permukaan lantai<small id="stScan">Tekan "Tampilkan di Ruangan"</small></span></li>
              <li data-s="place"><span class="st">${ic("check")}</span><span>Objek ditempatkan<small id="stPlace">Belum</small></span></li>
            </ul>
          </div>
          <div class="card card-pad">
            <h3 style="margin-bottom:12px">Objek Terdeteksi</h3>
            <div class="detected">
              <div class="ph"><img src="${asset(p.image)}" alt=""></div>
              <div><span class="code-tag">${p.code}</span><b style="display:block;margin-top:4px">${p.name}</b><span class="muted small">Ukuran nyata ${p.size} · ${p.hotspots.length} komponen</span></div>
            </div>
            <button class="btn btn-dark btn-block" style="margin-top:14px" id="arInfo2">${ic("info")} Informasi Objek</button>
          </div>
        </div>
      </div>

      <section class="section grid g-2">
        <div class="card card-pad">
          <h3 style="margin-bottom:14px">Panduan Penggunaan Kamera</h3>
          <ul class="guide-list">
            <li><span class="ico">${ic("camera")}</span><span><b>Izinkan akses kamera</b>Saat diminta browser, pilih "Izinkan" agar mode AR dapat berjalan.</span></li>
            <li><span class="ico">${ic("phone")}</span><span><b>Arahkan ke lantai</b>Pegang HP setinggi dada, arahkan kamera ke lantai, lalu gerakkan perlahan ke kiri dan kanan.</span></li>
            <li><span class="ico">${ic("sun")}</span><span><b>Gunakan ruangan terang</b>Lantai bertekstur dan cahaya cukup membuat pemindaian lebih cepat.</span></li>
            <li><span class="ico">${ic("hand")}</span><span><b>Atur objek</b>Geser untuk memindahkan, putar dengan dua jari, cubit untuk mengubah ukuran.</span></li>
          </ul>
        </div>
        <div class="card card-pad">
          <h3 style="margin-bottom:14px">Instruksi Pemindaian Marker</h3>
          <ul class="guide-list">
            <li><span class="ico">${ic("printer")}</span><span><b>Cetak marker</b>Unduh marker di bawah, lalu cetak berwarna dengan lebar 15 cm.</span></li>
            <li><span class="ico">${ic("target")}</span><span><b>Pindai di aplikasi Android</b>Buka menu Augmented Reality di aplikasi AR FSE FIRE PUMP (Unity), lalu arahkan kamera ke marker hingga bingkai berubah hijau.</span></li>
            <li><span class="ico">${ic("cube")}</span><span><b>Model muncul di atas marker</b>Model 3D sesuai kode marker tampil dan mengikuti posisi marker.</span></li>
          </ul>
          <div class="note" style="margin-top:16px">${ic("info")}<span>Versi web memakai AR tanpa marker (objek ditempatkan di lantai). Pelacakan marker gambar berjalan di aplikasi Android berbasis Unity + AR Foundation.</span></div>
        </div>
      </section>

      <section class="section">
        ${sectionHead("", "Unduh Marker AR")}
        <div class="marker-gallery">${PUMPS.map((q) => `
          <a class="card" href="${asset(q.marker)}" download="${q.marker.split("/").pop()}">
            <img src="${asset(q.marker)}" alt="Marker ${q.code} ${esc(q.name)}" loading="lazy">
            <span>${q.code} · ${q.short}${ic("download", "ic-sm")}</span></a>`).join("")}</div>
      </section>
      ${pager("ar")}`,
      after(view) {
        const mv = $("#arViewer", view), stage = $("#arStage", view), pill = $("#arPill", view), pillText = $("#arPillText", view);
        const st = (k, cls, text) => { const li = $(`[data-s="${k}"]`, view); li.className = cls; if (text != null) $("small", li).textContent = text; };
        const setPill = (cls, text) => { pill.className = "ar-pill " + cls; pillText.textContent = text; };
        const loadBar = $(".viewer-load i", stage);
        mv.addEventListener("progress", (e) => {
          const v = Math.round(e.detail.totalProgress * 100);
          loadBar.style.width = v + "%"; $("#stLoad", view).textContent = v + "%";
          if (v < 100) setPill("busy", `Memuat model 3D… ${v}%`);
        });
        mv.addEventListener("load", () => {
          setTimeout(() => (loadBar.style.opacity = 0), 400);
          st("load", "done", "Model siap");
          stage.classList.add("ready");
          if (mv.canActivateAR) {
            st("support", "done", "AR didukung perangkat ini"); st("scan", "active");
            setPill("ok", "Objek siap · tekan Tampilkan di Ruangan");
          } else {
            st("support", "warn", "Tidak didukung, mode 3D aktif");
            $("#arUnsupported", view).style.display = "flex";
            setPill("ok", "Objek siap · mode 3D (AR tidak didukung)");
          }
        });
        mv.addEventListener("error", () => { st("load", "warn", "Gagal memuat model"); setPill("err", "Model gagal dimuat"); });
        mv.addEventListener("ar-status", (e) => {
          const s = e.detail.status;
          if (s === "session-started") { st("scan", "active", "Gerakkan HP perlahan ke arah lantai"); setPill("busy", "Memindai permukaan…"); }
          if (s === "object-placed") { st("scan", "done", "Permukaan ditemukan"); st("place", "done", "Objek tampil di ruangan"); setPill("ok", "Objek ditempatkan"); toast(p.name + " ditempatkan"); }
          if (s === "failed") { st("scan", "warn", "Sesi AR gagal dimulai"); setPill("err", "AR gagal dimulai"); }
          if (s === "not-presenting") { setPill("ok", "Objek siap · tekan Tampilkan di Ruangan"); }
        });
        mv.addEventListener("ar-tracking", (e) => {
          if (e.detail.status === "not-tracking") setPill("busy", "Pelacakan hilang · gerakkan HP perlahan");
        });
        const ctl = wireViewer(stage, p, null);
        $("#markerList", view).addEventListener("click", (e) => {
          const b = e.target.closest("[data-id]"); if (b) location.hash = "#/ar/" + b.dataset.id;
        });
        $("#arBack", view).addEventListener("click", goBack);
        $("#arInfo", view).addEventListener("click", () => openDrawer(p));
        $("#arInfo2", view).addEventListener("click", () => openDrawer(p));
      }
    };
  };

  /* ---------- G. TENTANG ---------- */
  pages.tentang = () => ({
    crumbs: [["Tentang Aplikasi"]],
    html: `
    <section class="card about-hero">
      <svg viewBox="0 0 64 64" aria-hidden="true"><use href="#logo-mark"/></svg>
      <div>
        <span class="eyebrow" style="color:#FF6B6F">Tentang Aplikasi</span>
        <h1 style="margin-top:6px">AR FSE FIRE PUMP</h1>
        <p>${D.app.subtitle}</p>
        <div class="chips"><span class="chip">Versi ${D.app.version}</span><span class="chip">Windows Desktop</span><span class="chip">Android</span><span class="chip">Unity 6 · AR Foundation</span></div>
      </div>
    </section>

    <section class="section grid g-2">
      <div class="card card-pad">
        <h3 style="margin-bottom:10px">Deskripsi</h3>
        <p class="muted">AR FSE FIRE PUMP adalah media pembelajaran interaktif untuk mempelajari sistem fire pump pada bidang Fire Safety Engineering. Aplikasi menyajikan materi pengenalan, katalog lima jenis fire pump, komponen berlabel pada model 3D, serta fitur Augmented Reality yang menampilkan model fire pump berukuran nyata di lingkungan sekitar pengguna.</p>
      </div>
      <div class="card card-pad">
        <h3 style="margin-bottom:12px">Tujuan Pengembangan</h3>
        <ul class="goal-list">
          <li>${ic("flag")}<span>Memvisualisasikan peralatan fire pump yang sulit diakses langsung di ruang pompa.</span></li>
          <li>${ic("flag")}<span>Membantu pengguna mengenali jenis, klasifikasi, dan komponen fire pump.</span></li>
          <li>${ic("flag")}<span>Menjelaskan prinsip kerja dan urutan operasi pompa dalam sistem proteksi kebakaran.</span></li>
          <li>${ic("flag")}<span>Menyediakan media belajar mandiri yang interaktif di desktop dan smartphone.</span></li>
        </ul>
      </div>
    </section>

    <section class="section grid g-3">
      <div class="card info-card"><span class="ico">${ic("building")}</span><h3>Identitas Institusi</h3><p>${D.app.institution}<br>Mata kuliah: ${D.app.course}</p></div>
      <div class="card info-card"><span class="ico">${ic("users")}</span><h3>Pengembang</h3><p>${D.app.developer}</p></div>
      <div class="card info-card"><span class="ico">${ic("shield")}</span><h3>Rujukan Standar</h3><p>NFPA 20: Standard for the Installation of Stationary Pumps for Fire Protection<br>SNI 03-6570-2001: Instalasi pompa yang dipasang tetap untuk proteksi kebakaran</p></div>
    </section>

    <section class="section card table-wrap">
      <table class="tbl kv-tbl">
        <tr><th>Nama aplikasi</th><td>AR FSE FIRE PUMP</td></tr>
        <tr><th>Versi</th><td>${D.app.version} (${D.app.build})</td></tr>
        <tr><th>Platform target</th><td>Windows Desktop (1920 × 1080) dan Android (responsif)</td></tr>
        <tr><th>Game engine</th><td>Unity 6 (LTS) · AR Foundation · Google ARCore XR Plug-in</td></tr>
        <tr><th>Prototype web</th><td>HTML, CSS, JavaScript · &lt;model-viewer&gt; (Google, lisensi Apache 2.0)</td></tr>
        <tr><th>Aset 3D</th><td>5 model fire pump format .glb</td></tr>
        <tr><th>Tahun</th><td>${D.app.year}</td></tr>
      </table>
    </section>`
  });

  /* =========================================================
     ROUTER
     ========================================================= */
  const view = $("#view");
  const history_ = [];
  function parse() {
    const parts = (location.hash.replace(/^#\/?/, "") || "dashboard").split("/");
    return { route: parts[0] || "dashboard", arg: parts[1] };
  }
  function parentOf(route, arg) {
    if (route === "jenis" && arg) return "#/jenis";
    if (route === "ar" && arg) return "#/ar";
    return "#/dashboard";
  }
  function goBack() {
    if (history_.length > 1) history.back();
    else { const { route, arg } = parse(); location.hash = parentOf(route, arg); }
  }

  function render(route, arg, opts = {}) {
    let page;
    if (route === "jenis" && arg) page = pages.detail(arg);
    else if (pages[route]) page = pages[route](arg);
    if (!page) { location.hash = "#/dashboard"; return; }

    view.classList.remove("enter"); void view.offsetWidth;
    view.innerHTML = page.html;
    view.classList.add("enter");
    if (page.after) page.after(view);

    // Active nav
    const navKey = route;
    $$("#sideNav a").forEach((a) => a.classList.toggle("active", a.dataset.route === navKey));
    // Breadcrumb
    $("#crumbs").innerHTML = `<a href="#/dashboard">${ic("home", "ic-sm")}</a>` +
      (page.crumbs.length ? page.crumbs.map((c, i) => `${ic("chev-r")}${c[1] && i < page.crumbs.length - 1 ? `<a href="${c[1]}">${c[0]}</a>` : `<b>${c[0]}</b>`}`).join("") : `${ic("chev-r")}<b>Dashboard</b>`);
    // Title
    document.title = (page.crumbs.length ? page.crumbs[page.crumbs.length - 1][0] + " · " : "") + "AR FSE FIRE PUMP";
    $("#backBtn").style.visibility = route === "dashboard" ? "hidden" : "visible";
    document.body.classList.remove("nav-open");
    closeDrawer();
    if (opts.keepScroll != null) window.scrollTo(0, opts.keepScroll);
    else window.scrollTo(0, 0);
  }

  function onRoute() {
    const { route, arg } = parse();
    history_.push(location.hash);
    render(route, arg);
  }

  /* ---------- Global events ---------- */
  $("#backBtn").addEventListener("click", goBack);
  $("#menuBtn").addEventListener("click", () => document.body.classList.toggle("nav-open"));
  $("#scrim").addEventListener("click", () => document.body.classList.remove("nav-open"));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeDrawer(); document.body.classList.remove("nav-open"); } });
  window.addEventListener("hashchange", onRoute);

  /* ---------- Start ---------- */
  if (!location.hash) history.replaceState(null, "", "#/dashboard");
  onRoute();
  runSplash();
})();
