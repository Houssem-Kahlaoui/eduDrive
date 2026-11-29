import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { dashboardService } from '../../services/dashboardService';
import { forfaitService } from '../../services/forfaitService';
import { examenService } from '../../services/examenService';
import Badge from '../../components/ui/Badge';

export default function AdminDashboard() {
  const { data: seances = [], isLoading: loadSeances } = useQuery({
    queryKey: ['seances'],
    queryFn: dashboardService.getSeances,
  });

  const { data: candidats = [], isLoading: loadCandidats } = useQuery({
    queryKey: ['candidats'],
    queryFn: dashboardService.getCandidats,
  });

  const { data: moniteurs = [], isLoading: loadMoniteurs } = useQuery({
    queryKey: ['moniteurs'],
    queryFn: dashboardService.getMoniteurs,
  });

  const { data: vehicules = [], isLoading: loadVehicules } = useQuery({
    queryKey: ['vehicules'],
    queryFn: dashboardService.getVehicules,
  });

  const { data: forfaits = [], isLoading: loadForfaits } = useQuery({
    queryKey: ['forfaits'],
    queryFn: forfaitService.getForfaits,
  });

  const { data: examens = [], isLoading: loadExamens } = useQuery({
    queryKey: ['examens'],
    queryFn: examenService.getExamens,
  });

  if (loadSeances || loadCandidats || loadMoniteurs || loadVehicules || loadForfaits || loadExamens) {
    return <div style={{ textAlign: 'center', padding: '50px' }}>Chargement des données...</div>;
  }

  // --- 1. KPI OPÉRATIONNELS ---
  const nbCandidats = candidats.length;
  const candidatsAvecForfait = candidats.filter((c) => !!c.forfaitId).length;
  const candidatsSansForfait = nbCandidats - candidatsAvecForfait;
  const nbMoniteurs = moniteurs.length;
  const nbSeancesAConfirmer = seances.filter((s) => s.statut === 'PLANIFIEE').length;
  const nbVehiculesDispo = vehicules.filter((v) => v.etat === 'DISPONIBLE').length;
  const nbPretsExamen = candidats.filter((c) => c.statutFormation === 'PRET_EXAMEN').length;

  // --- 2. KPI FINANCIERS (Revenus issus des forfaits souscrits) ---
  const chiffreAffairesTotal = candidats.reduce((acc, c) => {
    if (!c.forfaitId) return acc;
    const forfait = forfaits.find((f) => Number(f.id) === Number(c.forfaitId));
    return acc + (forfait ? Number(forfait.prix || 0) : 0);
  }, 0);

  const panierMoyen = candidatsAvecForfait > 0 ? Math.round(chiffreAffairesTotal / candidatsAvecForfait) : 0;

  const statsParForfait = forfaits.map((f) => {
    const inscrits = candidats.filter((c) => Number(c.forfaitId) === Number(f.id)).length;
    const revenu = inscrits * Number(f.prix || 0);
    const pct = chiffreAffairesTotal > 0 ? Math.round((revenu / chiffreAffairesTotal) * 100) : 0;
    return { ...f, inscrits, revenu, pct };
  });

  // --- 3. KPI EXAMENS & RÉUSSITE ---
  const examensPasses = examens.filter((e) => e.resultat === 'REUSSI' || e.resultat === 'ECHOUE');
  const examensReussis = examens.filter((e) => e.resultat === 'REUSSI').length;
  const tauxReussite = examensPasses.length > 0 ? Math.round((examensReussis / examensPasses.length) * 100) : null;

  const examensAVenir = examens
    .filter((e) => e.resultat === 'EN_ATTENTE')
    .sort((a, b) => `${a.dateExamen}T${a.heure || '00:00'}`.localeCompare(`${b.dateExamen}T${b.heure || '00:00'}`))
    .slice(0, 4);

  // --- 4. PROCHAINES SÉANCES (uniquement PLANIFIEE ou CONFIRMEE) ---
  const getNomCandidat = (id) => {
    const c = candidats.find((cand) => Number(cand.id) === Number(id));
    return c ? `${c.prenom} ${c.nom}` : 'Inconnu';
  };

  const getNomMoniteur = (id) => {
    const m = moniteurs.find((mon) => Number(mon.id) === Number(id));
    return m ? `${m.prenom} ${m.nom}` : 'Inconnu';
  };

  const prochainesSeances = seances
    .filter((s) => s.statut === 'PLANIFIEE' || s.statut === 'CONFIRMEE')
    .sort((a, b) => `${a.dateSeance}T${a.heureDebut}`.localeCompare(`${b.dateSeance}T${b.heureDebut}`))
    .slice(0, 5);

  return (
    <div>
      <h2 style={{ marginBottom: '20px', fontSize: '22px' }}>Tableau de bord</h2>

      {/* Ligne 1 : KPI Opérationnels (Candidats + Sans forfait côte à côte) */}
      <div className="kp">
        <div className="card">
          <b>{nbCandidats}</b>
          <span>Candidats</span>
        </div>
        <div className="card">
          <b style={{ color: candidatsSansForfait > 0 ? 'var(--wa)' : 'var(--pri)' }}>
            {candidatsSansForfait}
          </b>
          <span>Candidats sans forfait</span>
        </div>
        <div className="card">
          <b>{nbMoniteurs}</b>
          <span>Moniteurs actifs</span>
        </div>
        <div className="card">
          <b>{nbSeancesAConfirmer}</b>
          <span>Séances à confirmer</span>
        </div>
        <div className="card">
          <b>{nbVehiculesDispo}/{vehicules.length}</b>
          <span>Véhicules disponibles</span>
        </div>
        <div className="card">
          <b>{nbPretsExamen}</b>
          <span>Prêts pour l’examen</span>
        </div>
      </div>

      {/* Ligne 2 : KPI Financiers & Réussite */}
      <div className="kp">
        <div className="card" style={{ borderLeft: '4px solid var(--ok)' }}>
          <b style={{ color: 'var(--ok)' }}>{chiffreAffairesTotal.toLocaleString('fr-TN')} DT</b>
          <span>Chiffre d'affaires forfaits</span>
        </div>
        <div className="card">
          <b>{panierMoyen.toLocaleString('fr-TN')} DT</b>
          <span>Panier moyen / candidat</span>
        </div>
        <div className="card">
          <b style={{ color: 'var(--gold)' }}>
            {tauxReussite !== null ? `${tauxReussite} %` : '—'}
          </b>
          <span>Taux de réussite examens ({examensReussis}/{examensPasses.length})</span>
        </div>
      </div>

      {/* Ligne 3 : Répartition Financière & Examens à venir */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px', marginTop: '20px' }}>
        
        {/* Bloc financier : Répartition par forfait */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ margin: 0 }}>Revenus par forfait</h3>
            <Link to="/admin/forfaits" className="btn o s">Gérer</Link>
          </div>

          {statsParForfait.length === 0 ? (
            <p style={{ color: 'var(--mut)', fontSize: '13px' }}>Aucun forfait configuré.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {statsParForfait.map((f) => (
                <div key={f.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                    <span>
                      <strong>{f.nom}</strong> ({f.inscrits} {f.inscrits > 1 ? 'inscrits' : 'inscrit'})
                    </span>
                    <strong style={{ color: 'var(--ok)' }}>{f.revenu.toLocaleString('fr-TN')} DT ({f.pct}%)</strong>
                  </div>
                  <div className="bar" style={{ height: '10px', margin: 0 }}>
                    <i style={{ width: `${f.pct}%`, background: 'var(--ok)' }}></i>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Bloc Examens à venir */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ margin: 0 }}>Prochains examens ({examensAVenir.length})</h3>
            <Link to="/admin/examens" className="btn o s">Voir tout</Link>
          </div>

          {examensAVenir.length === 0 ? (
            <p style={{ color: 'var(--mut)', fontSize: '13px' }}>Aucun examen en attente de passage.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {examensAVenir.map((ex) => (
                <div
                  key={ex.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: 'var(--soft)',
                    fontSize: '13px',
                  }}
                >
                  <div>
                    <strong>{getNomCandidat(ex.candidatId)}</strong>
                    <div style={{ fontSize: '12px', color: 'var(--mut)' }}>
                      {ex.type} • Le {ex.dateExamen} {ex.heure ? `à ${ex.heure.substring(0, 5)}` : ''}
                    </div>
                  </div>
                  <Badge status={ex.resultat} />
                </div>
              ))}
            </div>
          )}
        </div>

      </div>

      {/* Ligne 4 : Prochaines séances actives */}
      <div className="card" style={{ marginTop: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h3 style={{ margin: 0 }}>Prochaines séances à venir</h3>
          <Link to="/admin/seances" className="btn o s">Calendrier complet</Link>
        </div>

        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Heure</th>
                <th>Type</th>
                <th>Candidat</th>
                <th>Moniteur</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {prochainesSeances.length > 0 ? (
                prochainesSeances.map((s) => (
                  <tr key={s.id}>
                    <td>{s.dateSeance}</td>
                    <td>{s.heureDebut ? s.heureDebut.substring(0, 5) : ''}</td>
                    <td>{s.typeSeance}</td>
                    <td>{getNomCandidat(s.candidatId)}</td>
                    <td>{getNomMoniteur(s.moniteurId)}</td>
                    <td><Badge status={s.statut} /></td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', color: 'var(--mut)' }}>
                    Aucune séance planifiée ou confirmée à venir.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}