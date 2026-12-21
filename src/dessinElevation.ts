// Dessin des élévations (murs de pièce vus de face) sur un canevas 2D. Fonctions communes à la vue de face
// éditable (Konva, par des Shape), au PDF d'un mur (une page) et au dossier par pièce (murs dépliés côte à côte).
// Les distances et hauteurs sont écrites en clair : les pages sont ajustées au format, pas à une échelle ronde.
import { chaineCotes } from './elevation.ts';

// taille : largeur et hauteur réelles (m) d'un élément dessiné à l'échelle (radiateur, meuble), sinon symbole.
export type ElementDessin = {
  abscisse: number; hauteur: number | null; nom: string; repere?: string; couleur: string; d: string; texte?: string;
  taille?: [number, number]; motif?: 'fonte' | 'meuble'; alerte?: boolean;
};
// battant : zone du mur (m) cachée par la porte ouverte, du côté de ses gonds.
export type OuvertureDessin = { debut: number; fin: number; type: string; nom: string; bas: number; haut: number; battant?: [number, number] };
export type Repere = { X: (m: number) => number; Y: (m: number) => number; k: number }; // mètres → pixels
export type MurPlan = {
  lettre: string; ax: number; ay: number; bx: number; by: number; nx: number; ny: number; // face du mur, sur le plan (px)
  ouvertures: [number, number][]; // fractions de la longueur
  points: { x: number; y: number; couleur: string }[];
};
type Boite = { x: number; y: number; w: number; h: number };

// Hauteurs types (m), quand rien n'est saisi : [bas, haut]. Affichées comme telles sur les pages.
export const OUVERTURE: Record<string, [number, number]> = { porte: [0, 2.15], passage: [0, 2.15], fenetre: [1, 2.2] }; // fenêtre : allège 1 m, 1,20 m de haut
// Radiateur en fonte classique : largeur par défaut, hauteur, axe depuis le sol.
export const RADIATEUR = { largeur: 0.8, hauteur: 0.6, axe: 0.42 };
const virgule = (v: number, n = 2) => v.toFixed(n).replace('.', ',');
const cm = (m: number) => Math.round(m * 100);
const meublesDerriere = (els: ElementDessin[]) => [...els].sort((a, b) => +(b.motif === 'meuble') - +(a.motif === 'meuble'));

/** Face du mur du sol au plafond, règle des hauteurs (`regle`), zones de battant des portes, ouvertures. */
export function dessinerFond(g: CanvasRenderingContext2D, r: Repere, longueur: number, hsp: number, ouvertures: OuvertureDessin[], police: number, regle = true) {
  const { X, Y, k } = r;
  g.save();
  g.fillStyle = '#f9fafb';
  g.fillRect(X(0), Y(hsp), longueur * k, hsp * k);
  g.strokeStyle = '#9ca3af';
  g.lineWidth = 1.5;
  g.setLineDash([police * 0.6, police * 0.4]);
  g.strokeRect(X(0), Y(hsp), longueur * k, hsp * k);
  g.setLineDash([]);
  g.strokeStyle = '#374151';
  g.lineWidth = police * 0.25;
  g.beginPath();
  g.moveTo(X(0) - police, Y(0));
  g.lineTo(X(longueur) + police, Y(0));
  g.stroke();
  g.font = `${police}px system-ui, sans-serif`;
  if (regle) {
    g.fillStyle = '#6b7280';
    g.strokeStyle = '#9ca3af';
    g.lineWidth = 1;
    for (let h = 0; h <= hsp + 1e-9; h += 0.5) {
      g.beginPath();
      g.moveTo(X(0) - police * 0.8, Y(h));
      g.lineTo(X(0), Y(h));
      g.stroke();
      const t = String(cm(h));
      g.fillText(t, X(0) - police * 1.2 - g.measureText(t).width, Y(h) + police * 0.35);
    }
    g.fillText('cm', X(0) - police * 2.8, Y(hsp) - police * 0.8);
  }
  // Derrière la porte ouverte : hachures orange, pour ne pas y mettre d'interrupteur.
  for (const o of ouvertures) {
    if (!o.battant) continue;
    const [a, b] = o.battant, h = Math.min(o.haut, hsp);
    g.save();
    g.beginPath();
    g.rect(X(a), Y(h), (b - a) * k, h * k);
    g.fillStyle = 'rgb(251 146 60 / 0.12)';
    g.fill();
    g.clip();
    g.strokeStyle = 'rgb(234 88 12 / 0.35)';
    g.lineWidth = 1;
    g.beginPath();
    for (let x = X(a) - h * k; x < X(b); x += police * 0.8) (g.moveTo(x, Y(0)), g.lineTo(x + h * k, Y(h)));
    g.stroke();
    g.restore();
    g.fillStyle = '#c2410c';
    g.font = `${police * 0.85}px system-ui, sans-serif`;
    const t = 'porte ouverte';
    if (g.measureText(t).width < (b - a) * k) g.fillText(t, X((a + b) / 2) - g.measureText(t).width / 2, Y(h) + police * 1.2);
  }
  g.font = `${police}px system-ui, sans-serif`;
  for (const o of ouvertures) {
    const [bas, haut] = [Math.min(o.bas, hsp), Math.min(o.haut, hsp)];
    g.fillStyle = o.type === 'fenetre' ? '#e0f2fe' : '#fff';
    g.fillRect(X(o.debut), Y(haut), (o.fin - o.debut) * k, (haut - bas) * k);
    g.strokeStyle = '#374151';
    g.lineWidth = 2;
    if (o.type === 'passage') g.setLineDash([police * 0.5, police * 0.4]);
    g.strokeRect(X(o.debut), Y(haut), (o.fin - o.debut) * k, (haut - bas) * k);
    g.setLineDash([]);
    g.fillStyle = '#374151';
    const t = `${o.nom} ${cm(o.fin - o.debut)}×${cm(o.haut - o.bas)}${o.bas > 0 ? `, allège ${cm(o.bas)}` : ''}`;
    if (g.measureText(t).width < (o.fin - o.debut) * k + 2 * police) g.fillText(t, X((o.debut + o.fin) / 2) - g.measureText(t).width / 2, Y(haut) - police * 0.5);
  }
  g.restore();
}

/** Un élément centré en (x, y) : à l'échelle (radiateur en fonte, meuble) ou symbole de `taille` px. */
export function dessinerElement(g: CanvasRenderingContext2D, x: number, y: number, el: ElementDessin, k: number, taille: number) {
  g.save();
  if (el.taille) {
    const [lw, lh] = [el.taille[0] * k, el.taille[1] * k];
    g.fillStyle = el.motif === 'meuble' ? 'rgb(254 243 199 / 0.85)' : '#fff';
    g.fillRect(x - lw / 2, y - lh / 2, lw, lh);
    g.strokeStyle = el.couleur;
    g.lineWidth = 2;
    g.strokeRect(x - lw / 2, y - lh / 2, lw, lh);
    g.lineWidth = 1;
    if (el.motif === 'fonte') {
      // Un élément de fonte tous les 6 cm environ.
      const n = Math.max(2, Math.round(el.taille[0] / 0.06));
      g.beginPath();
      for (let j = 1; j < n; j++) (g.moveTo(x - lw / 2 + (j * lw) / n, y - lh / 2 + 3), g.lineTo(x - lw / 2 + (j * lw) / n, y + lh / 2 - 3));
      g.stroke();
    } else {
      const p = Math.max(9, Math.min(16, lh / 3));
      g.font = `${p}px system-ui, sans-serif`;
      g.fillStyle = el.couleur;
      if (g.measureText(el.nom).width < lw - 6) g.fillText(el.nom, x - g.measureText(el.nom).width / 2, y + p * 0.35);
    }
  } else {
    g.translate(x - taille / 2, y - taille / 2);
    g.scale(taille / 24, taille / 24);
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 24, 24);
    g.strokeStyle = el.couleur;
    g.lineWidth = 1.6;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.stroke(new Path2D(el.d));
    if (el.texte) {
      g.fillStyle = el.couleur;
      g.font = 'bold 7px system-ui, sans-serif';
      g.fillText(el.texte, 12 - g.measureText(el.texte).width / 2, 14.5);
    }
  }
  g.restore();
  if (el.alerte) {
    const [lw, lh] = el.taille ? [el.taille[0] * k, el.taille[1] * k] : [taille, taille];
    g.save();
    g.strokeStyle = '#dc2626';
    g.lineWidth = 2.5;
    g.strokeRect(x - lw / 2 - 4, y - lh / 2 - 4, lw + 8, lh + 8);
    g.restore();
  }
}

/** Points d'une chaîne de cotes : milieu des symboles, bords des éléments à l'échelle et des ouvertures. */
export function pointsCotes(elements: ElementDessin[], ouvertures: OuvertureDessin[]): number[] {
  return [
    ...elements.flatMap((el) => (el.taille ? [el.abscisse - el.taille[0] / 2, el.abscisse + el.taille[0] / 2] : [el.abscisse])),
    ...ouvertures.flatMap((o) => [o.debut, o.fin]),
  ];
}

/** Chaîne de cotes horizontale à l'ordonnée y : distances en cm entre angles, équipements et ouvertures. */
export function dessinerChaine(g: CanvasRenderingContext2D, r: Repere, y: number, longueur: number, points: number[], police: number) {
  const p = chaineCotes(longueur, points), { X } = r;
  g.save();
  g.strokeStyle = '#cc2aa6';
  g.fillStyle = '#cc2aa6';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(X(0), y);
  g.lineTo(X(longueur), y);
  for (const x of p) (g.moveTo(X(x), y - police * 0.45), g.lineTo(X(x), y + police * 0.45));
  g.stroke();
  g.font = `${police}px system-ui, sans-serif`;
  for (let i = 1; i < p.length; i++) {
    const t = String(cm(p[i] - p[i - 1])), l = g.measureText(t).width, place = X(p[i]) - X(p[i - 1]), mx = (X(p[i]) + X(p[i - 1])) / 2;
    if (l + 4 <= place) g.fillText(t, mx - l / 2, y - police * 0.35);
    else if (place > 3) g.fillText(t, mx - l / 2, y + police * 1.3 + (i % 2) * police); // trop court : en dessous, décalé
  }
  g.restore();
}

/** Mise à l'échelle des murs d'une pièce dans une boîte : px du plan → px de la boîte (x · s + dx). */
export function cadrer(murs: MurPlan[], boite: Boite) {
  const xs = murs.flatMap((m) => [m.ax, m.bx]), ys = murs.flatMap((m) => [m.ay, m.by]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const s = Math.min((boite.w - 40) / Math.max(1, x1 - x0), (boite.h - 40) / Math.max(1, y1 - y0));
  return { s, dx: boite.x + (boite.w - (x1 - x0) * s) / 2 - x0 * s, dy: boite.y + (boite.h - (y1 - y0) * s) / 2 - y0 * s };
}

/** Petit plan de la pièce : ses murs, leurs lettres, les ouvertures et les équipements ; `courant` en bleu. */
export function dessinerMiniPlan(g: CanvasRenderingContext2D, murs: MurPlan[], courant: string | null, boite: Boite, police: number) {
  const { s, dx, dy } = cadrer(murs, boite), P = (x: number, y: number) => [x * s + dx, y * s + dy] as const;
  g.save();
  g.fillStyle = '#fff';
  g.strokeStyle = '#e5e7eb';
  g.lineWidth = 1;
  g.fillRect(boite.x, boite.y, boite.w, boite.h);
  g.strokeRect(boite.x, boite.y, boite.w, boite.h);
  g.lineCap = 'round';
  for (const m of murs) {
    const [ax, ay] = P(m.ax, m.ay), [bx, by] = P(m.bx, m.by), actif = m.lettre === courant;
    g.strokeStyle = actif ? '#2563eb' : '#374151';
    g.lineWidth = actif ? police * 0.45 : police * 0.25;
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx, by);
    g.stroke();
    g.strokeStyle = '#38bdf8';
    g.lineWidth = police * 0.25;
    for (const [t0, t1] of m.ouvertures) {
      g.beginPath();
      g.moveTo(ax + (bx - ax) * t0, ay + (by - ay) * t0);
      g.lineTo(ax + (bx - ax) * t1, ay + (by - ay) * t1);
      g.stroke();
    }
    g.font = `bold ${police}px system-ui, sans-serif`;
    g.fillStyle = actif ? '#2563eb' : '#111827';
    const w = g.measureText(m.lettre).width;
    g.fillText(m.lettre, (ax + bx) / 2 + m.nx * police * 1.1 - w / 2, (ay + by) / 2 + m.ny * police * 1.1 + police * 0.35);
    for (const p of m.points) {
      const [x, y] = P(p.x, p.y);
      g.fillStyle = p.couleur;
      g.beginPath();
      g.arc(x, y, Math.max(2, police * 0.2), 0, 2 * Math.PI);
      g.fill();
    }
  }
  g.restore();
}

function page(titre: string, sousTitre: string) {
  const c = document.createElement('canvas');
  [c.width, c.height] = [2000, 1414]; // A4 paysage, ~170 dpi
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#111827';
  g.font = 'bold 40px system-ui, sans-serif';
  g.fillText(titre, 60, 80);
  g.font = '24px system-ui, sans-serif';
  g.fillStyle = '#4b5563';
  g.fillText(sousTitre, 60, 120);
  return { c, g };
}
function piedDePage(g: CanvasRenderingContext2D, lignes: string[]) {
  g.font = '19px system-ui, sans-serif';
  g.fillStyle = '#6b7280';
  lignes.forEach((t, i) => g.fillText(t, 60, 1414 - 70 + i * 28));
}

/** Un mur par page. `longueur` et `hsp` en mètres ; abscisses depuis l'angle gauche, vu depuis la pièce. */
export function dessinerElevation(titre: string, sousTitre: string, longueur: number, hsp: number, elements: ElementDessin[], ouvertures: OuvertureDessin[]): HTMLCanvasElement {
  const { c, g } = page(titre, sousTitre), L = c.width, H = c.height;
  const x0 = 170, haut = 260;
  // Étiquettes sous le sol, en rangées décalées quand elles se chevauchent. Un mur chargé (plan de travail)
  // demande plus de rangées : on réduit alors la hauteur du dessin pour qu'elles tiennent au-dessus du pied de page.
  const lignesDe = (el: ElementDessin) => [`${virgule(el.abscisse)} m · h ${el.hauteur === null ? '?' : cm(el.hauteur)}`, el.nom, ...(el.repere ? [el.repere] : [])];
  const etiquetes = elements.filter((el) => el.motif !== 'meuble'); // un meuble porte son nom, la chaîne de cotes le place
  const largeurs = etiquetes.map((el) =>
    Math.max(...lignesDe(el).map((t, i) => ((g.font = i === 0 ? 'bold 22px system-ui, sans-serif' : '19px system-ui, sans-serif'), g.measureText(t).width))) + 16,
  );
  let k = 0, rangs: number[] = [];
  for (let n = 3; n <= 10; n++) {
    k = Math.min((L - x0 - 90) / longueur, (H - haut - 130 - 50 - n * 86) / hsp); // pixels par mètre
    const fins: number[] = [];
    rangs = etiquetes.map((el, i) => {
      const x = x0 + el.abscisse * k;
      let r = 0;
      while (fins[r] !== undefined && x - largeurs[i] / 2 < fins[r]) r++;
      fins[r] = x + largeurs[i] / 2;
      return r;
    });
    if (Math.max(-1, ...rangs) < n) break;
  }
  const sol = haut + hsp * k, r: Repere = { X: (m) => x0 + m * k, Y: (m) => sol - m * k, k };

  dessinerFond(g, r, longueur, hsp, ouvertures, 20);
  const taille = 56;
  for (const el of meublesDerriere(elements)) {
    const [x, y] = [r.X(el.abscisse), r.Y(Math.min(el.hauteur ?? Math.min(1, hsp / 2), hsp))];
    if (el.motif !== 'meuble') {
      // Trait de rappel jusqu'au sol, vers l'étiquette.
      g.strokeStyle = '#9ca3af';
      g.lineWidth = 1.5;
      g.setLineDash([6, 6]);
      g.beginPath();
      g.moveTo(x, y + (el.taille ? (el.taille[1] * k) / 2 : taille / 2));
      g.lineTo(x, sol + 20);
      g.stroke();
      g.setLineDash([]);
    }
    dessinerElement(g, x, y, el, k, taille);
  }
  // Étiquettes : « distance · hauteur » en gras, puis le nom et le circuit.
  for (const [i, el] of etiquetes.entries()) {
    const x = r.X(el.abscisse), rg = rangs[i], yt = sol + 50 + rg * 86;
    if (rg) {
      g.strokeStyle = '#d1d5db';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(x, sol + 20);
      g.lineTo(x, yt - 22);
      g.stroke();
    }
    lignesDe(el).forEach((t, j) => {
      g.font = j === 0 ? 'bold 22px system-ui, sans-serif' : '19px system-ui, sans-serif';
      g.fillStyle = j === 0 ? (el.hauteur === null ? '#ea580c' : el.alerte ? '#dc2626' : '#111827') : el.couleur;
      g.fillText(t, x - g.measureText(t).width / 2, yt + j * 24);
    });
  }

  // Longueur du mur, puis la chaîne de cotes entre angles, équipements et ouvertures.
  g.strokeStyle = '#cc2aa6';
  g.fillStyle = '#cc2aa6';
  g.lineWidth = 2;
  const yc = haut - 95;
  g.beginPath();
  g.moveTo(r.X(0), yc);
  g.lineTo(r.X(longueur), yc);
  for (const xx of [r.X(0), r.X(longueur)]) (g.moveTo(xx, yc - 12), g.lineTo(xx, yc + 12));
  g.stroke();
  g.font = 'bold 24px system-ui, sans-serif';
  const t = `${virgule(longueur)} m`;
  g.fillText(t, r.X(longueur / 2) - g.measureText(t).width / 2, yc - 12);
  dessinerChaine(g, r, haut - 40, longueur, pointsCotes(elements, ouvertures), 19);
  piedDePage(g, [
    "Distances depuis l'angle gauche du mur, vu depuis la pièce ; hauteurs à l'axe du boîtier depuis le sol fini, en cm.",
    'Portes, fenêtres, meubles : hauteurs saisies, sinon valeurs types à vérifier sur place. Orange : hauteur non renseignée ; hachures : derrière la porte ouverte.',
  ]);
  return c;
}

/** Dossier d'une pièce (une page) : petit plan, résumé par mur, et tous les murs dépliés côte à côte. */
export function dessinerPiece(titre: string, sousTitre: string, hsp: number, murs: { lettre: string; longueur: number; elements: ElementDessin[]; ouvertures: OuvertureDessin[] }[], plan: MurPlan[]): HTMLCanvasElement {
  const { c, g } = page(titre, sousTitre), L = c.width, H = c.height;
  dessinerMiniPlan(g, plan, null, { x: 60, y: 150, w: 520, h: 470 }, 26);

  // Résumé par mur : chaque équipement et sa hauteur, regroupés.
  let y = 180;
  for (const m of murs) {
    if (y > 630) break;
    const groupes = new Map<string, number>();
    for (const el of m.elements) {
      const cle = el.motif === 'meuble' ? el.nom : `${el.nom} h${el.hauteur === null ? '?' : cm(el.hauteur)}`;
      groupes.set(cle, (groupes.get(cle) ?? 0) + 1);
    }
    g.font = 'bold 22px system-ui, sans-serif';
    g.fillStyle = '#111827';
    const tete = `${m.lettre} — ${virgule(m.longueur)} m : `;
    g.fillText(tete, 640, y);
    let x = 640 + g.measureText(tete).width;
    g.font = '21px system-ui, sans-serif';
    g.fillStyle = '#374151';
    const texte = [...groupes].map(([nom, n]) => (n > 1 ? `${n} × ${nom}` : nom)).join(' · ') || 'rien';
    for (const mot of texte.split(' ')) {
      const w = g.measureText(mot + ' ').width;
      if (x + w > L - 60) [x, y] = [680, y + 28];
      if (y > 630) break;
      g.fillText(mot, x, y);
      x += w;
    }
    y += 40;
  }

  // Murs dépliés, dans l'ordre du tour de la pièce : sur 1 à 3 rangées, celle qui les dessine le plus grand.
  const ecart = 50, x0 = 130, haut = 700, place = H - haut - 120;
  let meilleur = { k: 0, rangs: [murs] };
  for (let n = 1; n <= Math.min(3, murs.length); n++) {
    // Découpe en n rangées consécutives de longueurs proches.
    const cible = murs.reduce((s, m) => s + m.longueur, 0) / n, rangs: (typeof murs)[] = [[]];
    let cumul = 0;
    for (const m of murs) {
      if (rangs.length < n && rangs.at(-1)!.length && cumul + m.longueur / 2 > cible * rangs.length) rangs.push([]);
      rangs.at(-1)!.push(m);
      cumul += m.longueur;
    }
    const k = Math.min(...rangs.map((r) => (L - x0 - 60 - ecart * (r.length - 1)) / Math.max(0.1, r.reduce((s, m) => s + m.longueur, 0))), (place / rangs.length - 110) / hsp);
    if (k > meilleur.k) meilleur = { k, rangs };
  }
  const { k, rangs } = meilleur, taille = Math.max(34, Math.min(44, 0.2 * k));
  for (const [j, rang] of rangs.entries()) {
  const sol = haut + 60 + j * (place / rangs.length) + hsp * k;
  let gauche = x0;
  for (const [i, m] of rang.entries()) {
    const r: Repere = { X: (v) => gauche + v * k, Y: (v) => sol - v * k, k };
    dessinerFond(g, r, m.longueur, hsp, m.ouvertures, 15, i === 0);
    g.font = 'bold 22px system-ui, sans-serif';
    g.fillStyle = '#111827';
    const t = `${m.lettre} · ${virgule(m.longueur)} m`;
    g.fillText(t, r.X(m.longueur / 2) - g.measureText(t).width / 2, r.Y(hsp) - 14);
    for (const el of meublesDerriere(m.elements)) {
      const [x, yy] = [r.X(el.abscisse), r.Y(Math.min(el.hauteur ?? Math.min(1, hsp / 2), hsp))];
      dessinerElement(g, x, yy, el, k, taille);
      if (el.motif === 'meuble') continue;
      g.font = 'bold 14px system-ui, sans-serif';
      g.fillStyle = el.hauteur === null ? '#ea580c' : el.alerte ? '#dc2626' : '#111827';
      const ht = `h${el.hauteur === null ? '?' : cm(el.hauteur)}`;
      g.fillText(ht, x - g.measureText(ht).width / 2, yy + (el.taille ? (el.taille[1] * k) / 2 : taille / 2) + 15);
    }
    dessinerChaine(g, r, sol + 34, m.longueur, pointsCotes(m.elements, m.ouvertures), 15);
    gauche += m.longueur * k + ecart;
  }
  }
  piedDePage(g, [
    "Murs vus depuis la pièce, en tournant vers la droite à partir de A ; cotes en cm depuis les angles ; h : hauteur à l'axe du boîtier depuis le sol fini.",
    'Portes, fenêtres, meubles : hauteurs saisies, sinon valeurs types à vérifier sur place. Hachures : derrière la porte ouverte.',
  ]);
  return c;
}
