// Réglage automatique du nombre de couches qu'Ollama envoie sur la carte graphique (option num_gpu).
//
// Sous Windows avec Vulkan, un modèle un peu trop gros pour la mémoire vidéo n'échoue pas : le pilote en repousse une
// partie dans la RAM, et tout devient 5 à 7 fois plus lent. Ollama affiche pourtant « 100 % GPU ». Mesuré sur une
// RX 6600 (8 Go) : qwen3.5:9b à 3,8 jetons/s avec ses 33 couches sur la carte, 27,6 avec 30 couches. OLLAMA_GPU_OVERHEAD
// est ignoré avec Vulkan, d'où ce réglage par modèle.
//
// Après une réponse anormalement lente alors que tout est sur la carte, la réponse suivante laisse PAS couches au
// processeur. Si la vitesse fait au moins GAIN fois mieux, le réglage est gardé ; sinon PAS couches de plus, ESSAIS fois
// au plus, puis Ollama reprend la main. Un modèle réglé ne bouge plus.
const SEUIL_LENT = 12; // jetons/s : un 8B sur une carte qui le contient vraiment dépasse 25
const PAS = 3;
const ESSAIS = 3;
const GAIN = 1.5;
const JETONS_MIN = 20; // en dessous, la vitesse mesurée ne veut rien dire

// Vitesse d'écriture d'une réponse, toutes ses étapes (appels d'outils) comprises
function debitDe(statistiques) {
  const l = Array.isArray(statistiques) ? statistiques : [];
  const jetons = l.reduce((n, s) => n + (Number(s?.eval_count) || 0), 0);
  const duree = l.reduce((n, s) => n + (Number(s?.eval_duration) || 0), 0);
  return jetons >= JETONS_MIN && duree > 0 ? jetons / (duree / 1e9) : NaN;
}

function couchesPour(etat, modele) {
  const n = etat && typeof etat === 'object' ? etat[modele]?.couches : undefined;
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

// Nouvel état après une réponse locale : { debit, totalCouches (couches du modèle), toutSurCarte (vu par /api/ps) }
// Un « sans gain » vient souvent d'un PC saturé (pilote de la carte coincé, Discord, jeu) : il est oublié après un jour.
const OUBLI_SANS_GAIN = 24 * 3600e3;
function apresReponse(etat, modele, { debit, totalCouches, toutSurCarte }, maintenant = Date.now()) {
  let tous = etat && typeof etat === 'object' ? etat : {};
  if (tous[modele]?.sansGain && Number.isFinite(tous[modele].jusqua) && maintenant >= tous[modele].jusqua) {
    const { [modele]: _vieux, ...reste } = tous;
    tous = reste;
  }
  const e = tous[modele];
  if (!Number.isFinite(debit) || e?.regle) return tous;
  if (!couchesPour(tous, modele)) {
    if (debit >= SEUIL_LENT || !toutSurCarte || !Number.isInteger(totalCouches) || totalCouches <= PAS * ESSAIS) return tous;
    return { ...tous, [modele]: { couches: totalCouches - PAS, reference: debit, essai: 1 } };
  }
  // Gardé seulement si la vitesse est redevenue normale : un gain de 1,1 à 1,8 jetons/s ne prouve rien (PC saturé)
  if (debit >= e.reference * GAIN && debit >= SEUIL_LENT) return { ...tous, [modele]: { couches: e.couches, regle: true, debit: Math.round(debit * 10) / 10 } };
  if (e.essai < ESSAIS) return { ...tous, [modele]: { ...e, couches: e.couches - PAS, essai: e.essai + 1 } };
  return { ...tous, [modele]: { regle: true, sansGain: true, jusqua: maintenant + OUBLI_SANS_GAIN } };
}

// Le réglage partagé par l'app et la commande catai : état lu et écrit dans couches-gpu.json, Ollama interrogé
// (/api/ps : tout est-il sur la carte ? /api/show : combien de couches ?) seulement quand une réponse a été lente.
function creerReglage({ lire, ecrire, ollama, fetch = globalThis.fetch }) {
  let etat = lire() || {};
  const enregistrer = (nouveau) => { etat = nouveau; ecrire(etat); };
  return {
    couches: (modele) => couchesPour(etat, modele),
    // Un modèle retéléchargé a pu changer de taille : son réglage est refait
    oublier(modele) {
      if (!etat[modele]) return;
      const { [modele]: _ancien, ...reste } = etat;
      enregistrer(reste);
    },
    // Après une réponse d'Ollama de ce PC : 'essai' (la suite essaie un autre réglage), 'regle', 'sansGain' ou null
    async apres(modele, statistiques) {
      const debit = debitDe(statistiques);
      const avant = etat[modele];
      if (!Number.isFinite(debit) || (avant?.regle && !(avant.sansGain && Date.now() >= avant.jusqua)) || (!avant && debit >= SEUIL_LENT)) return null;
      try {
        const signal = AbortSignal.timeout(3000);
        const ps = await (await fetch(`${ollama}/api/ps`, { signal })).json();
        const charge = (ps.models || []).find((m) => m.name === modele || m.model === modele);
        const show = await (await fetch(`${ollama}/api/show`, { method: 'POST', body: JSON.stringify({ model: modele }), signal })).json();
        const info = show.model_info || {};
        const blocs = info[`${info['general.architecture']}.block_count`];
        const apres = apresReponse(etat, modele, {
          debit, totalCouches: Number.isInteger(blocs) ? blocs + 1 : null, // + la couche de sortie, comptée par Ollama
          toutSurCarte: !!charge && charge.size > 0 && charge.size_vram >= charge.size,
        });
        if (apres === etat) return null;
        enregistrer(apres);
        const e = etat[modele];
        return e.sansGain ? 'sansGain' : e.regle ? 'regle' : 'essai';
      } catch { return null; }
    },
  };
}

module.exports = { apresReponse, couchesPour, debitDe, creerReglage, SEUIL_LENT, PAS };
