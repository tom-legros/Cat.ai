// Une seule opération du chat normal sur Ollama à la fois, préchauffage et résumé compris.
// Un calcul annulé conserve sa place jusqu'à la fermeture effective de son transport.
// onAttente(avant) : combien de demandes passent avant celle-ci (l'active comprise), redit à chaque fois que la file avance.
function creerFileOllama() {
  let active = false;
  const attente = [];
  function suivante() {
    if (active || !attente.length) return;
    const demande = attente.shift();
    demande.signal?.removeEventListener('abort', demande.annuler);
    active = true;
    // Les suivantes avancent d'une place : elles le disent à l'interface
    attente.forEach((d, i) => { try { d.onAttente?.(i + 1); } catch { /* l'interface peut être fermée */ } });
    let liberee = false;
    demande.resolve(() => {
      if (liberee) return;
      liberee = true;
      active = false;
      suivante();
    });
  }
  return {
    get occupee() { return active || attente.length > 0; },
    prendre({ signal, onAttente } = {}) {
      if (signal?.aborted) return Promise.reject(signal.reason);
      return new Promise((resolve, reject) => {
        const demande = { resolve, signal, onAttente, annuler: () => {
          const index = attente.indexOf(demande);
          if (index < 0) return;
          attente.splice(index, 1);
          signal.removeEventListener('abort', demande.annuler);
          reject(signal.reason);
        } };
        attente.push(demande);
        signal?.addEventListener('abort', demande.annuler, { once: true });
        if (active) {
          try { onAttente?.(attente.length); } catch (err) {
            const index = attente.indexOf(demande);
            if (index >= 0) attente.splice(index, 1);
            signal?.removeEventListener('abort', demande.annuler);
            reject(err);
            return;
          }
        }
        suivante();
      });
    },
  };
}
module.exports = { creerFileOllama };
