/* Site Egeria : navigation entre les pages, menu du téléphone, détail des fonctions, scènes. */
(function () {
  "use strict";

  var ANGLAIS = document.documentElement.lang === "en";
  var vues = document.querySelectorAll(".vue");
  // chaque vue donne son adresse dans cette langue (#fonctions, #features…), son titre d'onglet, et son adresse dans l'autre langue
  var PAGES = {}, TITRES = {}, AUTRES = {};
  vues.forEach(function (v) { PAGES[v.dataset.ancre] = v.dataset.vue; TITRES[v.dataset.vue] = v.dataset.titre; AUTRES[v.dataset.vue] = v.dataset.autre; });
  var liens = document.getElementById("liens");
  var menu = document.getElementById("menu");

  // ------------------------------------------------------------ une page à la fois, choisie par l'adresse (#fonctions…)
  function montre(defile) {
    var nom = PAGES[location.hash.replace("#", "")] || "accueil";
    vues.forEach(function (v) { v.classList.toggle("active", v.dataset.vue === nom); });
    document.querySelectorAll("[data-lien]").forEach(function (a) {
      var actif = a.dataset.lien === nom;
      a.classList.toggle("actif", actif);
      if (actif) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    document.title = TITRES[nom];
    // le lien vers l'autre langue ouvre la même vue
    document.querySelectorAll("[data-fichier]").forEach(function (a) { a.href = a.dataset.fichier + (nom === "accueil" ? "" : "#" + AUTRES[nom]); });
    liens.classList.remove("ouvert");
    menu.setAttribute("aria-expanded", "false");
    if (defile) window.scrollTo(0, 0);
    compteVisite(nom);
  }

  // Mesure d'audience (GoatCounter, sans cookie) : une page vue par vue affichée, adresse et titre compris.
  // Le script de GoatCounter arrive en différé : une vue montrée avant lui est comptée à son arrivée.
  var enAttente = null;
  function compteVisite(nom) {
    if (!window.goatcounter) return;
    var vue = { path: location.pathname + (nom === "accueil" ? "" : location.hash), title: document.title };
    if (typeof window.goatcounter.count === "function") window.goatcounter.count(vue);
    else enAttente = vue;
  }
  var gc = document.getElementById("goatcounter");
  if (gc) gc.addEventListener("load", function () {
    if (enAttente && typeof window.goatcounter.count === "function") { window.goatcounter.count(enAttente); enAttente = null; }
  });
  window.addEventListener("hashchange", function () { montre(true); });
  montre(false);

  menu.addEventListener("click", function () {
    var ouvert = liens.classList.toggle("ouvert");
    menu.setAttribute("aria-expanded", ouvert ? "true" : "false");
  });

  // ------------------------------------------------------------ l'autre langue est proposée, jamais imposée
  // Sur la page française, à un navigateur qui n'est pas en français ; sur la page anglaise, à un navigateur en français.
  var invite = document.getElementById("invite");
  function note(cle, valeur) { try { if (valeur) sessionStorage.setItem(cle, valeur); return sessionStorage.getItem(cle); } catch (e) { return null; } }
  var navigateur = ((navigator.languages && navigator.languages[0]) || navigator.language || "").toLowerCase();
  var enFrancais = navigateur.indexOf("fr") === 0;
  if (invite && navigateur && (ANGLAIS ? enFrancais : !enFrancais) && !note("egeria-langue")) invite.hidden = false;
  if (invite) invite.querySelector("button").addEventListener("click", function () { invite.hidden = true; note("egeria-langue", "vue"); });
  document.querySelectorAll("[data-fichier]").forEach(function (a) { a.addEventListener("click", function () { note("egeria-langue", "choisie"); }); });

  // ------------------------------------------------------------ fonctions : une ligne ouverte à la fois, et sa capture en vitrine
  var fonctions = Array.prototype.slice.call(document.querySelectorAll(".fonction"));
  var jeux = document.querySelectorAll("#vitrine .jeu");
  fonctions.forEach(function (f) {
    f.querySelector(".ft").addEventListener("click", function () {
      fonctions.forEach(function (g) {
        var oui = g === f;
        g.classList.toggle("ouverte", oui);
        g.querySelector(".ft").setAttribute("aria-expanded", oui ? "true" : "false");
      });
      jeux.forEach(function (j) { j.classList.toggle("actif", j.dataset.f === f.dataset.f); });
      // sur téléphone, la ligne ouverte remonte en haut de l'écran une fois les autres refermées
      if (window.matchMedia("(max-width: 1000px)").matches) setTimeout(function () {
        window.scrollTo({ top: f.getBoundingClientRect().top + window.scrollY - 80, behavior: "smooth" });
      }, 380);
    });
  });

  // ------------------------------------------------------------ les deux scènes de « Comment ça marche »
  function scene(prefixe, options) {
    var o = { svg: document.getElementById(prefixe + "-svg"), curseur: document.getElementById(prefixe + "-curseur"),
              heure: document.getElementById(prefixe + "-heure"), hauteur: document.getElementById(prefixe + "-hauteur"),
              jouer: document.getElementById(prefixe + "-jouer"), modes: document.getElementById(prefixe + "-modes") };
    for (var k in options) o[k] = options[k];
    return window.EgeriaScene.monter(o);
  }
  var anime = document.documentElement.classList.contains("anim");
  var heros = null, tourne = null;
  if (window.EgeriaScene) {
    tourne = scene("ombres", { rayon: true });
    scene("trajet", { trajets: true });
    heros = scene("heros", { trajets: true });
  }

  // ------------------------------------------------------------ la barre du haut prend un fond dès qu'on défile
  var haut = document.querySelector(".haut");
  function colle() { haut.classList.toggle("colle", window.scrollY > 24); }
  window.addEventListener("scroll", colle, { passive: true });
  colle();

  // ------------------------------------------------------------ apparitions au défilement et chiffres qui montent
  function compte(el) {
    var fin = +el.dataset.compte, debut = null;
    function pas(ts) {
      if (debut === null) debut = ts;
      var p = Math.min(1, (ts - debut) / 1300), q = 1 - Math.pow(1 - p, 3);
      el.textContent = ANGLAIS ? Math.round(fin * q).toLocaleString("en-US") : Math.round(fin * q).toLocaleString("fr-FR").replace(/\u202f/g, "\u00a0");
      if (p < 1) requestAnimationFrame(pas);
    }
    requestAnimationFrame(pas);
  }
  if (anime) {
    var vus = 0;
    var guetteur = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (en, i) {
        if (!en.isIntersecting) return;
        var el = en.target; vus++;
        el.style.setProperty("--d", i);                     // les voisins apparaissent l'un après l'autre
        el.classList.add("vu");
        el.querySelectorAll("[data-compte]").forEach(compte);
        if (el.id === "saisons") balaie();
        if (el.id === "plateau-ombres" && tourne) { tourne.o.curseur.value = 8; tourne.marche(16); }   // la journée défile une fois, de 8 h à 16 h
        guetteur.unobserve(el);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    document.querySelectorAll("[data-r]").forEach(function (el) { guetteur.observe(el); });
    // filet de sécurité : si rien n'a pu être observé, tout s'affiche
    setTimeout(function () { if (!vus) document.querySelectorAll("[data-r]").forEach(function (el) { el.classList.add("vu"); }); }, 3000);
  }

  // ------------------------------------------------------------ été et hiver : on tire la diagonale, elle suit le doigt
  // x : position du trait, en % de la largeur. Le trait va de (x, 0) à (x + 100, 100) : 0 d'un coin à l'autre,
  // -100 tout en été, 100 tout en hiver. L'été est la partie au-dessus du trait.
  var saisons = document.getElementById("saisons"), sc = document.getElementById("saisons-curseur"), trait = document.getElementById("saisons-trait");
  var xTrait = 0, prise = null, anim = null;
  function diagonale(x) {
    x = Math.max(-100, Math.min(100, x)); xTrait = x;
    saisons.style.setProperty("--x", x + "%");
    trait.setAttribute("x1", x); trait.setAttribute("x2", x + 100);
    sc.value = Math.round(50 + x / 2);
  }
  function surTrait(e, doigt) {                              // le décalage du trait qui passe par le pointeur
    var r = saisons.getBoundingClientRect();                 // au doigt, seul le geste horizontal compte : le vertical fait défiler la page
    return 100 * (e.clientX - r.left) / r.width - (doigt ? 0 : 100 * (e.clientY - r.top) / r.height);
  }
  saisons.addEventListener("pointerdown", function (e) {
    if (e.button) return;
    if (anim) { cancelAnimationFrame(anim); anim = null; }
    var doigt = e.pointerType === "touch";
    prise = { id: e.pointerId, doigt: doigt, x0: xTrait, p0: surTrait(e, doigt) };   // on tire : le trait se déplace comme le doigt, sans sauter
    saisons.classList.add("tire");
    try { saisons.setPointerCapture(e.pointerId); } catch (err) {}
  });
  saisons.addEventListener("pointermove", function (e) {
    if (prise && e.pointerId === prise.id) diagonale(prise.x0 + surTrait(e, prise.doigt) - prise.p0);
  });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (t) {
    saisons.addEventListener(t, function () { prise = null; saisons.classList.remove("tire"); });
  });
  sc.addEventListener("input", function () { diagonale((+sc.value - 50) * 2); });   // au clavier : flèche droite, le trait va à droite
  function balaie() {                                        // un seul passage, de l'hiver vers l'été
    var debut = null;
    function pas(ts) {
      if (debut === null) debut = ts;
      var p = Math.min(1, (ts - debut) / 1600), q = 1 - Math.pow(1 - p, 3);
      diagonale(76 * (1 - q));
      anim = p < 1 ? requestAnimationFrame(pas) : null;
    }
    anim = requestAnimationFrame(pas);
  }

  // ------------------------------------------------------------ ouverture : le soleil se lève, puis la journée s'écoule
  if (heros) {
    var hc = document.getElementById("heros-curseur"), zone = document.getElementById("heros");
    if (!anime) { hc.value = 11; heros.dessine(11); }
    else {
      var h = 8, depart = null, avant = null, dernier = 0, repos = 0, visible = true;
      new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }).observe(zone);
      ["pointerdown", "input", "keydown"].forEach(function (ev) {
        hc.addEventListener(ev, function () { repos = performance.now() + 8000; h = +hc.value; });   // la main à l'utilisateur, huit secondes
      });
      zone.addEventListener("pointermove", function (ev) {    // une lueur suit le pointeur
        var r = zone.getBoundingClientRect();
        zone.style.setProperty("--mx", ((ev.clientX - r.left) / r.width * 100).toFixed(1) + "%");
        zone.style.setProperty("--my", ((ev.clientY - r.top) / r.height * 100).toFixed(1) + "%");
      });
      (function boucle(ts) {
        requestAnimationFrame(boucle);
        if (depart === null) depart = ts + 500;
        var dt = avant === null ? 0 : (ts - avant) / 1000; avant = ts;
        if (!visible || document.hidden || !zone.offsetParent || ts < repos) { h = +hc.value; return; }
        if (ts < depart) return;
        if (ts - depart < 2800) { var p = (ts - depart) / 2800; h = 8 + 3 * (1 - Math.pow(1 - p, 3)); }   // lever : de 8 h à 11 h
        else { h += dt * 0.11; if (h >= 20) h = 8; }                                                  // puis une heure toutes les neuf secondes
        if (ts - dernier < 45) return;
        dernier = ts; hc.value = h; heros.dessine(h);
      })(performance.now());
    }
  }
})();
