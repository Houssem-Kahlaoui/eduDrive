import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuthStore } from '../../store/authStore';
import { candidatService } from '../../services/candidatService';
import { forfaitService } from '../../services/forfaitService';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';

export default function CandidatDashboard() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const [isForfaitModalOpen, setIsForfaitModalOpen] = useState(false);

  const { data: profil, isLoading } = useQuery({
    queryKey: ['mon-profil', user.id],
    queryFn: () => candidatService.getMonProfil(user.id),
  });

  const { data: forfaits = [] } = useQuery({
    queryKey: ['forfaits'],
    queryFn: forfaitService.getForfaits,
  });

  const { data: seances = [] } = useQuery({
    queryKey: ['mes-seances', user.id],
    queryFn: () => candidatService.getMesSeances(user.id),
  });

  const { data: examens = [] } = useQuery({
    queryKey: ['mes-examens', user.id],
    queryFn: () => candidatService.getMesExamens(user.id),
  });

  const choisirForfaitMutation = useMutation({
    mutationFn: (forfaitId) => candidatService.choisirForfait(user.id, forfaitId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mon-profil', user.id] });
      setIsForfaitModalOpen(false);
      toast.success('Forfait souscrit avec succès !');
    },
    onError: (err) => {
      toast.error(err.response?.data?.erreur || 'Impossible de choisir ce forfait.');
    },
  });

  if (isLoading) return <div style={{ padding: '20px' }}>Chargement de votre suivi...</div>;
  if (!profil) return <div style={{ padding: '20px' }}>Profil introuvable.</div>;

  const forfaitActuel = forfaits.find((f) => Number(f.id) === Number(profil.forfaitId));

  // Calcul exact des heures effectuées et pourcentages selon le forfait réel
  const totalCode = forfaitActuel ? forfaitActuel.heuresCode : profil.heuresCodeRestantes;
  const codeRestant = profil.heuresCodeRestantes || 0;
  const codeEffectue = Math.max(0, totalCode - codeRestant);
  const pctCode = totalCode > 0 ? Math.min(100, Math.round((codeEffectue / totalCode) * 100)) : 0;

  const totalConduite = forfaitActuel ? forfaitActuel.heuresConduite : profil.heuresConduiteRestantes;
  const conduiteRestante = profil.heuresConduiteRestantes || 0;
  const conduiteEffectuee = Math.max(0, totalConduite - conduiteRestante);
  const pctConduite = totalConduite > 0 ? Math.min(100, Math.round((conduiteEffectuee / totalConduite) * 100)) : 0;

  const aConduite = profil.typePermis !== 'A1' && (totalConduite > 0 || conduiteRestante > 0);

  // Progression globale (moyenne pondérée des heures)
  const totalGlobal = totalCode + (aConduite ? totalConduite : 0);
  const effectueGlobal = codeEffectue + (aConduite ? conduiteEffectuee : 0);
  const pctGlobal = totalGlobal > 0 ? Math.min(100, Math.round((effectueGlobal / totalGlobal) * 100)) : 0;

  // Jours restants pour la validité du code
  const getValiditeCodeInfo = () => {
    if (!profil.dateValiditeCode) return { texte: 'Non validé', sousTexte: 'Après réussite au code' };
    const diff = new Date(profil.dateValiditeCode) - new Date();
    const jours = Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
    return { texte: `${jours} j`, sousTexte: `Expire le ${profil.dateValiditeCode}` };
  };
  const validiteCode = getValiditeCodeInfo();

  // Prochaine séance à venir
  const maintenant = new Date();
  const prochaineSeance = seances
    .filter((s) => (s.statut === 'PLANIFIEE' || s.statut === 'CONFIRMEE') && new Date(`${s.dateSeance}T${s.heureDebut}`) >= maintenant)
    .sort((a, b) => `${a.dateSeance}T${a.heureDebut}`.localeCompare(`${b.dateSeance}T${b.heureDebut}`))[0];

  // Étapes du parcours examen
  const etapes = [
    {
      key: 'CODE',
      titre: '1. Examen du Code',
      valide: profil.codeObtenu || !!profil.dateValiditeCode,
      tentatives: examens.filter((e) => e.type === 'CODE').length,
    },
    ...(profil.typePermis !== 'A1'
      ? [
          {
            key: 'CIRCULATION',
            titre: '2. Circulation',
            valide: profil.circulationObtenue,
            tentatives: `${examens.filter((e) => e.type === 'CIRCULATION').length} / 6`,
          },
          {
            key: 'MANOEUVRES',
            titre: '3. Manœuvres',
            valide: profil.manoeuvresObtenues,
            tentatives: `${examens.filter((e) => e.type === 'MANOEUVRES').length} / 2`,
          },
        ]
      : []),
  ];

  const forfaitsDisponibles = forfaits.filter((f) => {
    if (!f.actif) return false;
    if (profil.typePermis === 'A1') return f.typeForfait === 'CODE_SEUL' && f.heuresConduite === 0;
    return true;
  });

  return (
    <div>
      {/* En-tête */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ margin: 0 }}>Mon suivi de formation</h2>
          <span style={{ color: 'var(--mut)', fontSize: '13px' }}>
            Permis {profil.typePermis || 'B'} • Avancement global : <strong style={{ color: 'var(--pri)' }}>{pctGlobal}%</strong>
          </span>
        </div>
        <Button onClick={() => setIsForfaitModalOpen(true)}>
          {profil.forfaitId ? 'Changer de forfait' : 'Choisir un forfait'}
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="kp">
        <div className="card">
          <b>{codeRestant} h <span style={{ fontSize: '14px', fontWeight: 500 }}>/ {totalCode} h</span></b>
          <span>Code restant ({pctCode}% effectué)</span>
        </div>

        {aConduite && (
          <div className="card">
            <b>{conduiteRestante} h <span style={{ fontSize: '14px', fontWeight: 500 }}>/ {totalConduite} h</span></b>
            <span>Conduite restante ({pctConduite}% effectuée)</span>
          </div>
        )}

        <div className="card">
          <b>{validiteCode.texte}</b>
          <span>Validité code ({validiteCode.sousTexte})</span>
        </div>

        <div className="card">
          <Badge status={profil.statutFormation} />
          <span style={{ display: 'block', marginTop: '10px' }}>Statut de formation</span>
        </div>
      </div>

      {/* Grille 2 colonnes : Progression des heures + Feuille de route Examens */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px', marginTop: '20px' }}>
        
        {/* Carte 1 : Progression du forfait */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
            <h3 style={{ margin: 0 }}>Forfait : {profil.forfaitNom || 'Aucun'}</h3>
            <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--pri)', background: 'var(--soft)', padding: '4px 10px', borderRadius: '99px' }}>
              {pctGlobal}% complété
            </span>
          </div>

          {!profil.forfaitId ? (
            <p style={{ color: 'var(--mut)', fontSize: '14px' }}>
              Aucun forfait sélectionné. Cliquez sur « Choisir un forfait » pour démarrer votre formation.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {/* Barre Code */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '6px' }}>
                  <span><strong>Code de la route</strong> ({codeEffectue}h effectuées / {totalCode}h)</span>
                  <strong style={{ color: 'var(--gold)' }}>{pctCode}%</strong>
                </div>
                <div className="bar" style={{ height: '12px', margin: 0 }}>
                  <i style={{ width: `${pctCode}%`, transition: 'width 0.4s ease' }}></i>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--mut)', marginTop: '4px' }}>
                  Il vous reste <strong>{codeRestant} h</strong> de code.
                </div>
              </div>

              {/* Barre Conduite (affichée uniquement si le forfait en comporte) */}
              {aConduite && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '6px' }}>
                    <span><strong>Conduite pratique</strong> ({conduiteEffectuee}h effectuées / {totalConduite}h)</span>
                    <strong style={{ color: 'var(--ok)' }}>{pctConduite}%</strong>
                  </div>
                  <div className="bar" style={{ height: '12px', margin: 0 }}>
                    <i style={{ width: `${pctConduite}%`, background: 'var(--ok)', transition: 'width 0.4s ease' }}></i>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--mut)', marginTop: '4px' }}>
                    Il vous reste <strong>{conduiteRestante} h</strong> de conduite.
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Encart Prochaine séance */}
          <div style={{ marginTop: '22px', paddingTop: '16px', borderTop: '1px solid var(--bd)' }}>
            <span style={{ fontSize: '12px', color: 'var(--mut)', display: 'block', marginBottom: '6px' }}>
              PROCHAINE SÉANCE PLANIFIÉE
            </span>
            {prochaineSeance ? (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--soft)', padding: '10px 14px', borderRadius: '10px' }}>
                <div>
                  <strong>{prochaineSeance.typeSeance === 'CODE' ? 'Séance de Code' : 'Séance de Conduite'}</strong>
                  <div style={{ fontSize: '12px', color: 'var(--mut)' }}>
                    Le {prochaineSeance.dateSeance} à {prochaineSeance.heureDebut?.substring(0, 5)}
                  </div>
                </div>
                <Badge status={prochaineSeance.statut} />
              </div>
            ) : (
              <span style={{ fontSize: '13px', color: 'var(--mut)' }}>Aucune séance à venir pour le moment.</span>
            )}
          </div>
        </div>

        {/* Carte 2 : Étapes du permis */}
        <div className="card">
          <h3 style={{ marginBottom: '16px' }}>Étapes vers le permis</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {etapes.map((etape) => (
              <div
                key={etape.key}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  border: `1px solid ${etape.valide ? 'var(--ok)' : 'var(--bd)'}`,
                  background: etape.valide ? '#1f9d6312' : 'var(--bg)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: '14px' }}>{etape.titre}</div>
                  <div style={{ fontSize: '12px', color: 'var(--mut)' }}>
                    Tentatives effectuées : {etape.tentatives}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: '12px',
                    fontWeight: 700,
                    padding: '4px 10px',
                    borderRadius: '99px',
                    background: etape.valide ? '#1f9d6322' : 'var(--soft)',
                    color: etape.valide ? 'var(--ok)' : 'var(--mut)',
                  }}
                >
                  {etape.valide ? '✓ Validé' : 'À passer'}
                </span>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* Modale de sélection de forfait */}
      <Modal
        isOpen={isForfaitModalOpen}
        onClose={() => setIsForfaitModalOpen(false)}
        title="Choisir un forfait de formation"
      >
        {forfaitsDisponibles.length === 0 ? (
          <p style={{ color: 'var(--mut)' }}>Aucun forfait disponible pour votre profil actuellement.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {forfaitsDisponibles.map((f) => {
              const estActuel = Number(profil.forfaitId) === Number(f.id);
              return (
                <div
                  key={f.id}
                  style={{
                    border: '1px solid var(--bd)',
                    borderRadius: '8px',
                    padding: '14px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <strong>{f.nom}</strong>
                    <p style={{ margin: '4px 0', fontSize: '13px', color: 'var(--mut)' }}>
                      Code : {f.heuresCode} h {f.heuresConduite > 0 ? `| Conduite : ${f.heuresConduite} h` : ''}
                    </p>
                    <span style={{ fontWeight: 'bold', color: 'var(--pri)' }}>{f.prix} DT</span>
                  </div>
                  <Button
                    disabled={estActuel || choisirForfaitMutation.isPending}
                    onClick={() => choisirForfaitMutation.mutate(f.id)}
                  >
                    {estActuel ? 'Forfait actuel' : 'Souscrire'}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </Modal>
    </div>
  );
}