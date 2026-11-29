import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { seanceService } from '../../services/seanceService';
import { utilisateurService } from '../../services/utilisateurService';
import { vehiculeService } from '../../services/vehiculeService';
import Calendar from '../../components/ui/Calendar';
import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import ConfirmationModal from '../../components/ui/ConfirmationModal';

export default function AdminSeances() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSeance, setEditingSeance] = useState(null);
  
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [seanceToDelete, setSeanceToDelete] = useState(null);

  const queryClient = useQueryClient();

  const { data: seances = [], isLoading: loadS } = useQuery({ queryKey: ['seances'], queryFn: seanceService.getSeances });
  const { data: candidats = [] } = useQuery({ queryKey: ['candidats'], queryFn: utilisateurService.getCandidats });
  const { data: moniteurs = [] } = useQuery({ queryKey: ['moniteurs'], queryFn: utilisateurService.getMoniteurs });
  const { data: vehicules = [] } = useQuery({ queryKey: ['vehicules'], queryFn: vehiculeService.getVehicules });

  const { register, handleSubmit, reset, watch } = useForm();
  
  const typeSeance = watch('typeSeance', 'CONDUITE');

  // ✅ Calcule les heures réellement disponibles (solde - séances PLANIFIEE/CONFIRMEE en attente)
  const getCandidatDisponibilite = (candidat, type) => {
    // ✅ Permis A1 : seules les séances de CODE sont autorisées
    if (candidat.typePermis === 'A1' && type === 'CONDUITE') {
      return { eligible: false, label: `${candidat.prenom} ${candidat.nom} (Permis A1 - Code uniquement)` };
    }

    if (!candidat.forfaitId) {
      return { eligible: false, label: `${candidat.prenom} ${candidat.nom} (Aucun forfait)` };
    }

    const seancesEnCours = seances.filter(
      (s) =>
        Number(s.candidatId) === Number(candidat.id) &&
        s.typeSeance === type &&
        (s.statut === 'PLANIFIEE' || s.statut === 'CONFIRMEE') &&
        (!editingSeance || Number(s.id) !== Number(editingSeance.id))
    ).length;

    const soldeBrut = type === 'CODE' ? candidat.heuresCodeRestantes : candidat.heuresConduiteRestantes;
    const heuresDispo = Math.max(0, (soldeBrut || 0) - seancesEnCours);

    if (heuresDispo <= 0) {
      return {
        eligible: false,
        label: `${candidat.prenom} ${candidat.nom} (0h ${type.toLowerCase()} disponible)`
      };
    }

    return {
      eligible: true,
      label: `${candidat.prenom} ${candidat.nom} (${heuresDispo}h ${type.toLowerCase()} dispo)`
    };
  };

  const saveMutation = useMutation({
    mutationFn: (data) => {
      // ✅ Double validation frontend avant l'appel API
      const candidatSelectionne = candidats.find((c) => Number(c.id) === Number(data.candidatId));
      if (candidatSelectionne) {
        const dispo = getCandidatDisponibilite(candidatSelectionne, data.typeSeance);
        if (!dispo.eligible) {
          throw new Error(
            candidatSelectionne.typePermis === 'A1' && data.typeSeance === 'CONDUITE'
              ? "Ce candidat est au permis A1 : seules les séances de code sont autorisées."
              : !candidatSelectionne.forfaitId
                ? "Ce candidat n'a pas encore de forfait actif."
                : `Ce candidat n'a plus d'heures de ${data.typeSeance.toLowerCase()} disponibles.`
          );
        }
      }

      if (data.typeSeance === 'CODE') data.vehiculeId = null;
      if (data.vehiculeId === '') data.vehiculeId = null;

      if (editingSeance) return seanceService.updateSeance(editingSeance.id, data);
      return seanceService.createSeance(data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['seances'] });
      queryClient.invalidateQueries({ queryKey: ['candidats'] });
      setIsModalOpen(false);
      reset();
      
      if (editingSeance) {
        toast.success('Séance modifiée avec succès !');
      } else {
        toast.success('Séance planifiée avec succès !');
      }
      
      setEditingSeance(null);
    },
    onError: (error) => {
      toast.error(error.response?.data?.erreur || error.message || "Erreur lors de l'enregistrement");
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => seanceService.deleteSeance(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['seances'] });
      setIsModalOpen(false);       
      setIsConfirmOpen(false);     
      toast.success('Séance supprimée avec succès !');
    },
    onError: (error) => {
      toast.error(error.response?.data?.erreur || "Erreur lors de la suppression");
    }
  });

  const handleDayClick = (date) => {
    setEditingSeance(null);
    reset({
      dateSeance: date,
      heureDebut: '09:00',
      duree: 60,
      typeSeance: 'CONDUITE',
      candidatId: '',
      moniteurId: '',
      vehiculeId: ''
    });
    setIsModalOpen(true);
  };

  const handleEventClick = (seance) => {
    setEditingSeance(seance);
    reset({
      dateSeance: seance.dateSeance,
      heureDebut: seance.heureDebut,
      duree: seance.duree,
      typeSeance: seance.typeSeance,
      candidatId: seance.candidatId,
      moniteurId: seance.moniteurId,
      vehiculeId: seance.vehiculeId || ''
    });
    setIsModalOpen(true);
  };

  const handleDelete = () => {
    setSeanceToDelete(editingSeance.id);
    setIsConfirmOpen(true);
  };

  if (loadS) return <div style={{ padding: '20px' }}>Chargement...</div>;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h2>Calendrier des séances</h2>
        <p style={{ color: 'var(--mut)', fontSize: '14px' }}>Cliquez sur un jour pour planifier une séance.</p>
      </div>

      <Calendar 
        seances={seances} 
        onDayClick={handleDayClick} 
        onEventClick={handleEventClick} 
        role="admin"
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={`${editingSeance ? 'Détails de la séance' : 'Planifier une séance'}`}
      >
        <form className="fm" onSubmit={handleSubmit((data) => saveMutation.mutate(data))} style={{ gap: '12px' }}>
          
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label>Date</label>
              <input type="date" {...register('dateSeance', { required: 'Requis' })} />
            </div>
            <div>
              <label>Heure</label>
              <input type="time" {...register('heureDebut', { required: 'Requis' })} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label>Type</label>
              <select {...register('typeSeance')}>
                <option value="CONDUITE">Conduite</option>
                <option value="CODE">Code</option>
              </select>
            </div>
            <div>
              <label>Durée (min)</label>
              <input type="number" step="15" {...register('duree', { required: 'Requis' })} />
            </div>
          </div>

          <div>
            <label>Candidat</label>
            <select {...register('candidatId', { required: 'Requis' })}>
              <option value="">— Choisir un candidat éligible —</option>
              {candidats.map((c) => {
                const { eligible, label } = getCandidatDisponibilite(c, typeSeance);
                return (
                  <option key={c.id} value={c.id} disabled={!eligible}>
                    {label}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label>Moniteur</label>
            <select {...register('moniteurId', { required: 'Requis' })}>
              <option value="">— Choisir —</option>
              {moniteurs.map(m => <option key={m.id} value={m.id}>{m.prenom} {m.nom}</option>)}
            </select>
          </div>

          {typeSeance === 'CONDUITE' && (
            <div>
              <label>Véhicule</label>
              <select {...register('vehiculeId', { required: 'Requis pour la conduite' })}>
                <option value="">— Choisir —</option>
                {vehicules.map(v => <option key={v.id} value={v.id}>{v.marque} {v.modele} ({v.immatriculation})</option>)}
              </select>
            </div>
          )}

          {editingSeance && (
            <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--bd)' }}>
              <p>Statut : <Badge status={editingSeance.statut} /></p>
              
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'space-between', marginTop: '15px' }}>
                <button type="button" className="btn s r" onClick={handleDelete}>Supprimer</button>
                <Button type="submit" disabled={saveMutation.isPending}>
                  {saveMutation.isPending ? '...' : 'Enregistrer les modifications'}
                </Button>
              </div>
            </div>
          )}

          {!editingSeance && (
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '15px' }}>
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Annuler</Button>
              <Button type="submit" disabled={saveMutation.isPending}>Planifier</Button>
            </div>
          )}

        </form>
      </Modal>

      <ConfirmationModal
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        onConfirm={() => deleteMutation.mutate(seanceToDelete)}
        title="Annuler la séance"
        message="Voulez-vous vraiment annuler cette séance ? Cette action est irréversible."
        confirmText="Annuler la séance"
        isDanger={true}
      />
    </div>
  );
}