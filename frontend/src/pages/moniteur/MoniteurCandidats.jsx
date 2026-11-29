import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { moniteurService } from '../../services/moniteurService';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import { toast } from 'sonner';

const EPREUVES = [
  { key: 'CODE', label: 'Code de la route', max: null },
  { key: 'CIRCULATION', label: 'Circulation', max: 6 },
  { key: 'MANOEUVRES', label: 'Manœuvres', max: 2 },
];

export default function MoniteurCandidats() {
  const queryClient = useQueryClient();
  const [selectedCandidat, setSelectedCandidat] = useState(null);

  const { data: candidats = [], isLoading } = useQuery({
    queryKey: ['mes-candidats'],
    queryFn: moniteurService.getMesCandidats,
  });

  // ✅ Chargement des examens du candidat sélectionné
  const { data: examens = [], isLoading: loadExamens } = useQuery({
    queryKey: ['candidat-examens', selectedCandidat?.id],
    queryFn: () => moniteurService.getCandidatExamens(selectedCandidat.id),
    enabled: !!selectedCandidat,
  });

  // ✅ Mutation unique pour passer à PRET_EXAMEN ou revenir à EN_COURS
  const changerStatutMutation = useMutation({
    mutationFn: ({ candidat, nouveauStatut }) => {
      const data = {
        nom: candidat.nom,
        prenom: candidat.prenom,
        email: candidat.email,
        telephone: candidat.telephone,
        dateNaissance: candidat.dateNaissance,
        typePermis: candidat.typePermis,
        adresse: candidat.adresse,
        actif: candidat.actif,
        forfaitId: candidat.forfaitId,
        statutFormation: nouveauStatut,
      };
      return moniteurService.declarerPret(candidat.id, data);
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['mes-candidats'] });
      if (variables.nouveauStatut === 'PRET_EXAMEN') {
        toast.success("Candidat déclaré prêt pour l'examen !");
      } else {
        toast.info("Déclaration « Prêt pour l'examen » annulée.");
      }
    },
    onError: (err) => toast.error(err.response?.data?.erreur || 'Erreur lors de la mise à jour'),
  });

  // Calcule le nombre de tentatives et le dernier résultat pour une épreuve donnée
  const getStatsEpreuve = (type) => {
    const liste = examens
      .filter((e) => e.type === type)
      .sort((a, b) => (b.numeroTentative || 0) - (a.numeroTentative || 0));

    return {
      tentatives: liste.length,
      dernierResultat: liste.length > 0 ? liste[0].resultat : null,
      dejaReussi: liste.some((e) => e.resultat === 'REUSSI'),
    };
  };

  if (isLoading) return <div style={{ padding: '20px' }}>Chargement des candidats...</div>;

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h2 style={{ margin: 0 }}>Mes candidats</h2>
        <span style={{ color: 'var(--mut)', fontSize: '13px' }}>
          Cliquez sur un candidat pour voir son dossier et ses tentatives d'examens.
        </span>
      </div>

      <div className="tw">
        <table>
          <thead>
            <tr>
              <th>Candidat</th>
              <th>Permis</th>
              <th>Forfait</th>
              <th>Code restant</th>
              <th>Conduite restante</th>
              <th>Statut</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {candidats.map((c) => (
              <tr
                key={c.id}
                onClick={() => setSelectedCandidat(c)}
                style={{ cursor: 'pointer', transition: 'background 0.15s' }}
                title="Cliquer pour voir les détails et résultats d'examens"
              >
                <td style={{ fontWeight: 600, color: 'var(--pri)' }}>
                  {c.prenom} {c.nom}
                </td>
                <td>{c.typePermis || 'B'}</td>
                <td>{c.forfaitNom || '—'}</td>
                <td>{c.heuresCodeRestantes} h</td>
                <td>{c.heuresConduiteRestantes} h</td>
                <td><Badge status={c.statutFormation} /></td>
                <td onClick={(e) => e.stopPropagation()}>
                  {c.statutFormation === 'EN_COURS' ? (
                    <button
                      className="btn s g"
                      onClick={() => changerStatutMutation.mutate({ candidat: c, nouveauStatut: 'PRET_EXAMEN' })}
                      disabled={changerStatutMutation.isPending}
                    >
                      Déclarer prêt
                    </button>
                  ) : c.statutFormation === 'PRET_EXAMEN' ? (
                    <button
                      className="btn s r"
                      onClick={() => changerStatutMutation.mutate({ candidat: c, nouveauStatut: 'EN_COURS' })}
                      disabled={changerStatutMutation.isPending}
                    >
                      Annuler
                    </button>
                  ) : (
                    <span style={{ color: 'var(--mut)', fontSize: '12px' }}>—</span>
                  )}
                </td>
              </tr>
            ))}
            {candidats.length === 0 && (
              <tr>
                <td colSpan="7" style={{ textAlign: 'center', color: 'var(--mut)' }}>
                  Aucun candidat trouvé.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* ✅ MODALE DÉTAILS DU CANDIDAT & TENTATIVES D'EXAMENS */}
      <Modal
        isOpen={!!selectedCandidat}
        onClose={() => setSelectedCandidat(null)}
        title={selectedCandidat ? `Suivi de ${selectedCandidat.prenom} ${selectedCandidat.nom}` : ''}
      >
        {selectedCandidat && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {/* 1. Informations générales */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '10px',
                background: 'var(--soft)',
                padding: '14px',
                borderRadius: '12px',
                fontSize: '13px',
              }}
            >
              <div><strong>Email :</strong> {selectedCandidat.email}</div>
              <div><strong>Téléphone :</strong> {selectedCandidat.telephone || '—'}</div>
              <div><strong>Type de permis :</strong> Permis {selectedCandidat.typePermis || 'B'}</div>
              <div><strong>Forfait :</strong> {selectedCandidat.forfaitNom || 'Aucun'}</div>
              <div>
                <strong>Heures restantes :</strong> {selectedCandidat.heuresCodeRestantes}h Code / {selectedCandidat.heuresConduiteRestantes}h Conduite
              </div>
              <div>
                <strong>Validité Code :</strong> {selectedCandidat.dateValiditeCode || 'Non validé'}
              </div>
            </div>

            {/* 2. Bilan par épreuve (Tentatives & Résultat) */}
            <div>
              <h4 style={{ marginBottom: '10px' }}>Bilan par épreuve</h4>
              {loadExamens ? (
                <p style={{ color: 'var(--mut)', fontSize: '13px' }}>Chargement des résultats...</p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
                  {EPREUVES.filter((ep) => !(selectedCandidat.typePermis === 'A1' && ep.key !== 'CODE')).map((ep) => {
                    const stats = getStatsEpreuve(ep.key);
                    const statutAffiche = stats.dejaReussi ? 'REUSSI' : stats.dernierResultat;

                    return (
                      <div
                        key={ep.key}
                        style={{
                          border: '1px solid var(--bd)',
                          borderRadius: '12px',
                          padding: '12px',
                          background: 'var(--bg)',
                        }}
                      >
                        <div style={{ fontWeight: 600, fontSize: '13px', marginBottom: '6px' }}>
                          {ep.label}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--mut)', marginBottom: '8px' }}>
                          Tentatives : <strong>{stats.tentatives}{ep.max ? ` / ${ep.max}` : ''}</strong>
                        </div>
                        {statutAffiche ? (
                          <Badge status={statutAffiche} />
                        ) : (
                          <span style={{ fontSize: '11px', color: 'var(--mut)' }}>Non passé</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 3. Historique détaillé des examens */}
            <div>
              <h4 style={{ marginBottom: '10px' }}>Historique des passages</h4>
              {!loadExamens && examens.length === 0 ? (
                <p style={{ color: 'var(--mut)', fontSize: '13px' }}>Aucun examen enregistré pour ce candidat.</p>
              ) : (
                <div className="tw">
                  <table>
                    <thead>
                      <tr>
                        <th>Épreuve</th>
                        <th>Tentative</th>
                        <th>Date</th>
                        <th>Heure</th>
                        <th>Résultat</th>
                      </tr>
                    </thead>
                    <tbody>
                      {examens.map((ex) => (
                        <tr key={ex.id}>
                          <td>{ex.type}</td>
                          <td>N° {ex.numeroTentative}</td>
                          <td>{ex.dateExamen}</td>
                          <td>{ex.heure ? ex.heure.substring(0, 5) : '—'}</td>
                          <td><Badge status={ex.resultat} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}