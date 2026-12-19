/* Scène en fil de fer du site Egeria.
   Tout est calculé ici, dans le navigateur, comme l'appli le fait sur le téléphone :
   - position du soleil : algorithme de la NOAA, pour Paris, un 15 juillet ;
   - ombre d'un bâtiment : enveloppe convexe de son emprise et de l'emprise déplacée ;
   - ombre d'un arbre : une ellipse ;
   - coût d'une rue : longueur x (1 + k x part au soleil), k = 0, 1 ou 4.
   Le quartier est imaginaire. */
(function () {
  "use strict";

  var LAT = 48.8566, LON = 2.3522;           // Paris
  var JOUR = Date.UTC(2026, 6, 15);          // 15 juillet 2026
  var DECALAGE_H = 2;                        // heure d'été
  var RAD = Math.PI / 180;

  // ---------------------------------------------------------------- soleil
  function soleil(heureLocale) {
    var t = JOUR + (heureLocale - DECALAGE_H) * 3600000;
    var jd = t / 86400000 + 2440587.5;
    var T = (jd - 2451545.0) / 36525;
    var L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
    var M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
    var e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
    var Mr = M * RAD;
    var C = Math.sin(Mr) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
            Math.sin(2 * Mr) * (0.019993 - 0.000101 * T) + Math.sin(3 * Mr) * 0.000289;
    var om = (125.04 - 1934.136 * T) * RAD;
    var lam = L0 + C - 0.00569 - 0.00478 * Math.sin(om);
    var eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
    var eps = (eps0 + 0.00256 * Math.cos(om)) * RAD;
    var decl = Math.asin(Math.sin(eps) * Math.sin(lam * RAD));
    var y = Math.pow(Math.tan(eps / 2), 2);
    var L0r = L0 * RAD;
    var eqt = 4 / RAD * (y * Math.sin(2 * L0r) - 2 * e * Math.sin(Mr) + 4 * e * y * Math.sin(Mr) * Math.cos(2 * L0r) -
              0.5 * y * y * Math.sin(4 * L0r) - 1.25 * e * e * Math.sin(2 * Mr));
    var minutes = ((heureLocale - DECALAGE_H) * 60 % 1440 + 1440) % 1440;
    var tst = ((minutes + eqt + 4 * LON) % 1440 + 1440) % 1440;
    var H = (tst / 4 - 180) * RAD;
    var la = LAT * RAD;
    var cosz = Math.sin(la) * Math.sin(decl) + Math.cos(la) * Math.cos(decl) * Math.cos(H);
    var z = Math.acos(Math.max(-1, Math.min(1, cosz)));
    var a = Math.acos(Math.max(-1, Math.min(1, (Math.sin(la) * Math.cos(z) - Math.sin(decl)) / (Math.cos(la) * Math.sin(z))))) / RAD;
    var az = H > 0 ? (a + 180) % 360 : (540 - a) % 360;
    return { az: az, el: 90 - z / RAD };
  }

  // ---------------------------------------------------------------- le quartier (mètres, x vers l'est, y vers le nord)
  var COLS = [[0, 58], [72, 130], [144, 202], [216, 274]];
  var ROWS = [[0, 48], [62, 110], [124, 172]];
  var HAUTEURS = [[[18, 24], [22, 16], [20, 26], [15, 21]],
                  [[23, 17], null, null, [19, 25]],          // la place, sans bâtiment
                  [[16, 22], [25, 19], [17, 23], [21, 15]]];
  var BATIMENTS = [];
  ROWS.forEach(function (r, j) {
    COLS.forEach(function (c, i) {
      var hs = HAUTEURS[j][i];
      if (!hs) return;
      var xm = c[0] + (c[1] - c[0]) * ((i + j) % 2 ? 0.44 : 0.58);
      BATIMENTS.push({ x0: c[0], x1: xm, y0: r[0], y1: r[1], h: hs[0] });
      BATIMENTS.push({ x0: xm, x1: c[1], y0: r[0], y1: r[1], h: hs[1] });
    });
  });
  var ARBRES = [[92, 100, 11, 5.5], [110, 100, 12, 6], [128, 100, 11, 5.5], [164, 100, 12, 6], [182, 100, 11, 5.5]]; // x, y, hauteur, rayon
  var XC = [-7, 65, 137, 209, 281], YC = [-7, 55, 117, 179];   // axes des rues
  var DEPART = [65, -7], ARRIVEE = [209, 179];
  var SOL = [[-24, -22], [298, -22], [298, 194], [-24, 194]];
  var SEUIL_SOLEIL = 5;                                         // sous 5° de hauteur, l'appli ne dessine rien

  function enveloppe(pts) {
    pts = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    var bas = [], haut = [], i, p;
    for (i = 0; i < pts.length; i++) { p = pts[i]; while (bas.length >= 2 && cr(bas[bas.length - 2], bas[bas.length - 1], p) <= 0) bas.pop(); bas.push(p); }
    for (i = pts.length - 1; i >= 0; i--) { p = pts[i]; while (haut.length >= 2 && cr(haut[haut.length - 2], haut[haut.length - 1], p) <= 0) haut.pop(); haut.push(p); }
    bas.pop(); haut.pop();
    return bas.concat(haut);
  }
  function vecteur(h, s) {                                       // déplacement du sommet vers son ombre
    var d = h / Math.tan(s.el * RAD), a = s.az * RAD;
    return [-d * Math.sin(a), -d * Math.cos(a)];
  }
  function ombres(s) {
    if (s.el < SEUIL_SOLEIL) return [];
    var polys = [];
    BATIMENTS.forEach(function (b) {
      var v = vecteur(b.h, s);
      var coins = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];
      polys.push(enveloppe(coins.concat(coins.map(function (c) { return [c[0] + v[0], c[1] + v[1]]; }))));
    });
    ARBRES.forEach(function (a) {
      var v = vecteur(a[2] - a[3], s), r = a[3];
      var cx = a[0] + v[0], cy = a[1] + v[1], ga = r / Math.sin(s.el * RAD);
      var n = Math.hypot(v[0], v[1]) || 1, ux = v[0] / n, uy = v[1] / n, e = [];
      for (var k = 0; k < 28; k++) { var t = k * Math.PI / 14; e.push([cx + ga * Math.cos(t) * ux - r * Math.sin(t) * uy, cy + ga * Math.cos(t) * uy + r * Math.sin(t) * ux]); }
      polys.push(e);
    });
    return polys;
  }
  function dedans(p, poly) {
    var c = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var a = poly[i], b = poly[j];
      if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }

  // ---------------------------------------------------------------- trajets
  var ARETES = [];
  XC.forEach(function (x) { for (var i = 0; i < YC.length - 1; i++) ARETES.push([[x, YC[i]], [x, YC[i + 1]]]); });
  YC.forEach(function (y) { for (var i = 0; i < XC.length - 1; i++) ARETES.push([[XC[i], y], [XC[i + 1], y]]); });
  ARETES.push([[65, 55], [209, 117]], [[65, 117], [209, 55]]);   // les deux diagonales de la place
  function cle(p) { return p[0] + "," + p[1]; }

  function partSoleil(a, b, polys) {
    var L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
    var n = Math.max(2, Math.floor(L / 5)), meilleur = 1;
    [-4, 4].forEach(function (cote) {                            // les deux trottoirs : on garde le plus ombragé
      var s = 0;
      for (var k = 0; k < n; k++) {
        var t = (k + 0.5) / n * L, p = [a[0] + ux * t - uy * cote, a[1] + uy * t + ux * cote], abri = false;
        for (var q = 0; q < polys.length && !abri; q++) abri = dedans(p, polys[q]);
        if (!abri) s++;
      }
      meilleur = Math.min(meilleur, s / n);
    });
    return { L: L, f: meilleur };
  }
  function trajets(polys, plein) {
    var vois = {};
    ARETES.forEach(function (ar) {
      var m = plein ? { L: Math.hypot(ar[1][0] - ar[0][0], ar[1][1] - ar[0][1]), f: 1 } : partSoleil(ar[0], ar[1], polys);
      (vois[cle(ar[0])] = vois[cle(ar[0])] || []).push({ v: ar[1], L: m.L, f: m.f });
      (vois[cle(ar[1])] = vois[cle(ar[1])] || []).push({ v: ar[0], L: m.L, f: m.f });
    });
    function chemin(k) {                                         // Dijkstra, le graphe n'a que vingt nœuds
      var dist = {}, prec = {}, fait = {}, d0 = cle(DEPART), fin = cle(ARRIVEE);
      dist[d0] = 0;
      for (;;) {
        var u = null, du = Infinity;
        for (var n in dist) if (!fait[n] && dist[n] < du) { du = dist[n]; u = n; }
        if (u === null || u === fin) break;
        fait[u] = true;
        vois[u].forEach(function (w) {
          var nd = du + w.L * (1 + k * w.f), c = cle(w.v);
          if (!(c in dist) || nd < dist[c]) { dist[c] = nd; prec[c] = u; }
        });
      }
      var ch = [fin];
      while (ch[ch.length - 1] !== d0) ch.push(prec[ch[ch.length - 1]]);
      return ch.reverse().map(function (c) { return c.split(",").map(Number); });
    }
    return { court: chemin(0), equilibre: chemin(1), ombre: chemin(4) };
  }

  // ---------------------------------------------------------------- projection : caméra au nord, regard vers le sud
  var BETA = 203 * RAD, PHI = 54 * RAD;
  var F = [Math.sin(BETA), Math.cos(BETA)], R = [Math.cos(BETA), -Math.sin(BETA)];
  var CX = 137, CY = 86, RAYON_CIEL = 205;
  function proj(x, y, z) {
    var dx = x - CX, dy = y - CY;
    return [dx * R[0] + dy * R[1], -((dx * F[0] + dy * F[1]) * Math.sin(PHI) + (z || 0) * Math.cos(PHI))];
  }
  function ciel(s) {
    var a = s.az * RAD, e = s.el * RAD;
    return proj(CX + RAYON_CIEL * Math.sin(a) * Math.cos(e), CY + RAYON_CIEL * Math.cos(a) * Math.cos(e), RAYON_CIEL * Math.sin(e));
  }
  function pts(l) { return l.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" "); }
  function profondeur(x, y) { return (x - CX) * F[0] + (y - CY) * F[1]; }

  var OR = "#F5BE56", OR_CLAIR = "#FBD589", CRAIE = "#F3EEE4", BLEU = "#0E86BD", FOND = "#2E2D3A", CARTE = "#403E4F";
  var OBJETS = BATIMENTS.map(function (b) { return { b: b, p: profondeur((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2) }; })
    .concat(ARBRES.map(function (a) { return { a: a, p: profondeur(a[0], a[1]) }; }))
    .sort(function (u, v) { return v.p - u.p; });                // du plus loin au plus proche

  var numero = 0;
  function Scene(o) {
    this.o = o; this.id = "sc" + (++numero);
    this.min = +o.curseur.min; this.max = +o.curseur.max;
    this.mode = "ombre";
    // cadre fixe : le sol, les toits et toute la course du soleil
    var tous = SOL.map(function (p) { return proj(p[0], p[1]); });
    BATIMENTS.forEach(function (b) { tous.push(proj(b.x0, b.y1, b.h), proj(b.x1, b.y0, b.h)); });
    this.course = [];
    for (var h = this.min; h <= this.max + 1e-6; h += 0.25) { var p = ciel(soleil(h)); this.course.push(p); tous.push([p[0] - 18, p[1] - 18], [p[0] + 18, p[1] + 18]); }
    var xs = tous.map(function (p) { return p[0]; }), ys = tous.map(function (p) { return p[1]; });
    var x0 = Math.min.apply(null, xs) - 4, y0 = Math.min.apply(null, ys) - 4;
    this.vb = [x0, y0, Math.max.apply(null, xs) + 4 - x0, Math.max.apply(null, ys) + 4 - y0];
    o.svg.setAttribute("viewBox", this.vb.map(function (v) { return v.toFixed(1); }).join(" "));
    var moi = this;
    o.curseur.addEventListener("input", function () { moi.arret(); moi.dessine(+o.curseur.value); });
    if (o.jouer) o.jouer.addEventListener("click", function () { if (moi.t) moi.arret(); else moi.marche(); });
    if (o.modes) o.modes.addEventListener("click", function (ev) {
      var b = ev.target.closest("button[data-mode]"); if (!b) return;
      moi.mode = b.dataset.mode;
      o.modes.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      moi.dessine(+o.curseur.value);
    });
    this.dessine(+o.curseur.value);
  }
  Scene.prototype.marche = function (fin) {                    // fin : heure d'arrêt, la fin du curseur par défaut
    var moi = this, o = this.o, avant = null;
    fin = fin || this.max;
    if (+o.curseur.value >= fin - 0.01) o.curseur.value = this.min;
    o.jouer.textContent = MOTS.pause;
    function pas(ts) {
      if (avant !== null) {
        var h = +o.curseur.value + (ts - avant) / 1000 * 1.5;    // une heure et demie par seconde
        if (h >= fin) { o.curseur.value = fin; moi.dessine(fin); moi.arret(); return; }
        o.curseur.value = h; moi.dessine(h);
      }
      avant = ts; moi.t = requestAnimationFrame(pas);
    }
    this.t = requestAnimationFrame(pas);
  };
  // les textes écrits par la scène, dans la langue de la page
  var ANGLAIS = document.documentElement.lang === "en";
  var MOTS = ANGLAIS ? { jouer: "▶ Move the sun", pause: "❚❚ Pause", bas: "sun too low for shade", depart: "Start", arrivee: "Destination" }
                     : { jouer: "▶ Faire tourner le soleil", pause: "❚❚ Pause", bas: "soleil trop bas pour les ombres", depart: "Départ", arrivee: "Arrivée" };
  function texteHeure(H, mn) {
    var m = (mn < 10 ? "0" : "") + mn;
    if (!ANGLAIS) return H + " h " + m;
    return ((H + 11) % 12 + 1) + ":" + m + (H % 24 < 12 ? " am" : " pm");
  }
  function texteHauteur(el) { return ANGLAIS ? "sun " + Math.round(el) + "° above the horizon" : "soleil à " + Math.round(el) + "° de hauteur"; }

  Scene.prototype.arret = function () {
    if (this.t) cancelAnimationFrame(this.t);
    this.t = null;
    if (this.o.jouer) this.o.jouer.textContent = MOTS.jouer;
  };
  Scene.prototype.dessine = function (h) {
    var o = this.o, id = this.id, s = soleil(h), polys = ombres(s), e = [];
    var sol = pts(SOL.map(function (p) { return proj(p[0], p[1]); }));
    var trait = 'stroke="' + CRAIE + '" stroke-opacity=".78" stroke-width=".62" stroke-linejoin="round"';
    e.push('<defs><linearGradient id="lum' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + OR + '" stop-opacity=".30"/><stop offset="1" stop-color="' + OR + '" stop-opacity=".16"/></linearGradient>' +
           '<radialGradient id="halo' + id + '"><stop offset="0" stop-color="' + OR + '" stop-opacity=".55"/><stop offset="1" stop-color="' + OR + '" stop-opacity="0"/></radialGradient>' +
           '<clipPath id="sol' + id + '"><polygon points="' + sol + '"/></clipPath></defs>');
    // le sol éclairé, puis les ombres, opaques : leurs recouvrements ne se voient pas
    e.push('<polygon points="' + sol + '" fill="' + (s.el < SEUIL_SOLEIL ? "#2B2A36" : "url(#lum" + id + ")") + '"/>');
    e.push('<g clip-path="url(#sol' + id + ')">' + polys.map(function (q) {
      return '<polygon points="' + pts(q.map(function (p) { return proj(p[0], p[1]); })) + '" fill="#2B2A36"/>';
    }).join("") + "</g>");
    e.push('<polygon points="' + sol + '" fill="none" stroke="' + CRAIE + '" stroke-opacity=".16" stroke-width=".6"/>');
    OBJETS.forEach(function (ob) {
      if (ob.a) {
        var a = ob.a, p0 = proj(a[0], a[1]), p1 = proj(a[0], a[1], a[2] - a[3]);
        e.push('<line x1="' + p0[0].toFixed(1) + '" y1="' + p0[1].toFixed(1) + '" x2="' + p1[0].toFixed(1) + '" y2="' + p1[1].toFixed(1) + '" stroke="' + CRAIE + '" stroke-opacity=".7" stroke-width=".6"/>' +
               '<circle cx="' + p1[0].toFixed(1) + '" cy="' + p1[1].toFixed(1) + '" r="' + a[3] + '" fill="' + FOND + '" fill-opacity=".45" stroke="' + CRAIE + '" stroke-opacity=".75" stroke-width=".6"/>' +
               '<ellipse cx="' + p1[0].toFixed(1) + '" cy="' + p1[1].toFixed(1) + '" rx="' + a[3] + '" ry="' + (a[3] * 0.42).toFixed(1) + '" fill="none" stroke="' + CRAIE + '" stroke-opacity=".35" stroke-width=".45"/>');
        return;
      }
      var b = ob.b;
      e.push('<polygon points="' + pts([proj(b.x0, b.y0), proj(b.x1, b.y0), proj(b.x1, b.y1), proj(b.x0, b.y1)]) + '" fill="none" stroke="' + CRAIE + '" stroke-opacity=".22" stroke-width=".45"/>' +
             '<polygon points="' + pts([proj(b.x1, b.y0), proj(b.x1, b.y1), proj(b.x1, b.y1, b.h), proj(b.x1, b.y0, b.h)]) + '" fill="' + CARTE + '" fill-opacity=".50" ' + trait + "/>" +
             '<polygon points="' + pts([proj(b.x0, b.y1), proj(b.x1, b.y1), proj(b.x1, b.y1, b.h), proj(b.x0, b.y1, b.h)]) + '" fill="' + FOND + '" fill-opacity=".62" ' + trait + "/>" +
             '<polygon points="' + pts([proj(b.x0, b.y0, b.h), proj(b.x1, b.y0, b.h), proj(b.x1, b.y1, b.h), proj(b.x0, b.y1, b.h)]) + '" fill="' + CARTE + '" fill-opacity=".30" ' + trait + "/>");
    });
    if (o.trajets) {
      var t = trajets(polys, s.el < SEUIL_SOLEIL);
      var court = pts(t.court.map(function (p) { return proj(p[0], p[1], 0.3); }));
      var choisi = pts(t[this.mode].map(function (p) { return proj(p[0], p[1], 0.3); }));
      var rond = 'fill="none" stroke-linecap="round" stroke-linejoin="round"';
      e.push('<polyline points="' + choisi + '" ' + rond + ' stroke="#1E2233" stroke-width="5.6"/>' +
             '<polyline points="' + choisi + '" ' + rond + ' stroke="' + BLEU + '" stroke-width="3.4"/>');
      if (this.mode !== "court") e.push('<polyline points="' + court + '" ' + rond + ' stroke="' + CRAIE + '" stroke-width="2.4" stroke-dasharray="1 5.2"/>');
      var d = proj(DEPART[0], DEPART[1], 0.3), a2 = proj(ARRIVEE[0], ARRIVEE[1], 0.3);
      var tx = 'font-family="Inter, sans-serif" font-size="7.6" font-weight="600" fill="' + CRAIE + '"';
      e.push('<circle cx="' + d[0].toFixed(1) + '" cy="' + d[1].toFixed(1) + '" r="5.4" fill="' + BLEU + '" stroke="#fff" stroke-width="2"/>' +
             '<circle cx="' + a2[0].toFixed(1) + '" cy="' + a2[1].toFixed(1) + '" r="5.4" fill="' + OR + '" stroke="' + FOND + '" stroke-width="2"/>' +
             '<text x="' + (d[0] - 10).toFixed(1) + '" y="' + (d[1] - 9).toFixed(1) + '" text-anchor="end" ' + tx + ">" + MOTS.depart + "</text>" +
             '<text x="' + (a2[0] + 10).toFixed(1) + '" y="' + (a2[1] + 12).toFixed(1) + '" ' + tx + ">" + MOTS.arrivee + "</text>");
    }
    if (o.rayon && s.el >= SEUIL_SOLEIL) {                       // un rayon : du ciel au coin d'un toit, puis au bout de son ombre
      var bt = BATIMENTS.filter(function (b) { return b.x0 === 216 && b.y0 === 62; })[0], v = vecteur(bt.h, s);
      var k = RAYON_CIEL * Math.sin(s.el * RAD) / bt.h;          // le rayon part de la même distance que le soleil dessiné
      var haut = proj(bt.x0, bt.y1, bt.h), bout = proj(bt.x0 + v[0], bt.y1 + v[1]), loin = proj(bt.x0 - v[0] * k, bt.y1 - v[1] * k, bt.h * (1 + k));
      e.push('<line x1="' + loin[0].toFixed(1) + '" y1="' + loin[1].toFixed(1) + '" x2="' + haut[0].toFixed(1) + '" y2="' + haut[1].toFixed(1) + '" stroke="' + OR + '" stroke-opacity=".6" stroke-width=".8" stroke-dasharray="2.5 2.5"/>' +
             '<line x1="' + haut[0].toFixed(1) + '" y1="' + haut[1].toFixed(1) + '" x2="' + bout[0].toFixed(1) + '" y2="' + bout[1].toFixed(1) + '" stroke="' + OR + '" stroke-width="1"/>' +
             '<circle cx="' + haut[0].toFixed(1) + '" cy="' + haut[1].toFixed(1) + '" r="1.6" fill="' + OR + '"/><circle cx="' + bout[0].toFixed(1) + '" cy="' + bout[1].toFixed(1) + '" r="2" fill="' + OR + '"/>');
    }
    // la course du soleil, un point par heure, et le soleil
    e.push('<polyline points="' + pts(this.course) + '" fill="none" stroke="' + OR_CLAIR + '" stroke-opacity=".55" stroke-width=".8" stroke-dasharray="1.2 3.2" stroke-linecap="round"/>');
    for (var hh = Math.ceil(this.min); hh <= this.max; hh++) { var ph = ciel(soleil(hh)); e.push('<circle cx="' + ph[0].toFixed(1) + '" cy="' + ph[1].toFixed(1) + '" r="1.1" fill="' + OR_CLAIR + '" fill-opacity=".8"/>'); }
    var ps = ciel(s);
    e.push('<circle cx="' + ps[0].toFixed(1) + '" cy="' + ps[1].toFixed(1) + '" r="15" fill="url(#halo' + id + ')"/><circle cx="' + ps[0].toFixed(1) + '" cy="' + ps[1].toFixed(1) + '" r="5.6" fill="' + OR + '"/>');
    o.svg.innerHTML = e.join("");
    // lecture de l'heure, comme sous le curseur de l'appli
    var H = Math.floor(h + 1e-6), mn = Math.round((h - H) * 60); if (mn === 60) { H++; mn = 0; }
    if (o.heure) o.heure.textContent = texteHeure(H, mn);
    if (o.hauteur) o.hauteur.textContent = s.el < SEUIL_SOLEIL ? MOTS.bas : texteHauteur(s.el);
    o.curseur.style.setProperty("--p", ((h - this.min) / (this.max - this.min) * 100).toFixed(1) + "%");
    o.curseur.setAttribute("aria-valuetext", texteHeure(H, mn));
  };

  window.EgeriaScene = { monter: function (o) { return new Scene(o); }, soleil: soleil };
})();
