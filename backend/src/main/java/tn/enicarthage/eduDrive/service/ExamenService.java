package tn.enicarthage.eduDrive.service;

import tn.enicarthage.eduDrive.dao.CandidatDAO;
import tn.enicarthage.eduDrive.dao.ExamenDAO;
import tn.enicarthage.eduDrive.exception.ResourceNotFoundException;
import tn.enicarthage.eduDrive.exception.ValidationException;
import tn.enicarthage.eduDrive.model.Candidat;
import tn.enicarthage.eduDrive.model.Examen;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;

public class ExamenService {
    private static final Set<String> TYPES = Set.of("CODE", "CIRCULATION", "MANOEUVRES");
    private static final Set<String> RESULTATS = Set.of("REUSSI", "ECHOUE", "EN_ATTENTE");
    private static final int MAX_CIRCULATION = 6;
    private static final int MAX_MANOEUVRE = 2;

    private final ExamenDAO examenDAO;
    private final CandidatDAO candidatDAO;

    public ExamenService() {
        this(new ExamenDAO(), new CandidatDAO());
    }
    public ExamenService(ExamenDAO e, CandidatDAO c) {
        this.examenDAO = e;
        this.candidatDAO = c;
    }

    public List<Examen> getAll() { return examenDAO.findAll(); }

    public List<Examen> getByCandidat(Long id) { return examenDAO.findByCandidatId(id); }

    public Examen getById(Long id) {
        Examen e = examenDAO.findById(id);
        if (e == null) throw new ResourceNotFoundException("Examen introuvable : " + id);
        return e;
    }

    public void create(Examen e) {
        if (e.getCandidatId() == null) throw new ValidationException("Le candidat est obligatoire.");
        if (e.getType() == null) throw new ValidationException("Le type d'examen est obligatoire.");
        if (!TYPES.contains(e.getType())) throw new ValidationException("Type d'examen invalide.");
        if (e.getDateExamen() == null) throw new ValidationException("La date d'examen est obligatoire.");

        if (e.getDateExamen().isBefore(LocalDate.now())) {
            throw new ValidationException("Impossible de planifier un examen dans le passé.");
        }

        Candidat candidat = candidatDAO.findById(e.getCandidatId());
        if (candidat == null) {
            throw new ResourceNotFoundException("Candidat introuvable : " + e.getCandidatId());
        }
        if (!"PRET_EXAMEN".equals(candidat.getStatutFormation())) {
            throw new ValidationException("Le candidat n'est pas encore déclaré prêt pour l'examen par son moniteur.");
        }

        // ✅ Vérifier expiration éventuelle du code (15 mois)
        boolean codeValide = candidat.isCodeObtenu()
                && candidat.getDateValiditeCode() != null
                && !e.getDateExamen().isAfter(candidat.getDateValiditeCode());

        if ("CODE".equals(e.getType())) {
            if (codeValide) {
                throw new ValidationException("Ce candidat a déjà obtenu le Code (valide jusqu'au " + candidat.getDateValiditeCode() + ").");
            }
        } else if ("CIRCULATION".equals(e.getType())) {
            if ("A1".equals(candidat.getTypePermis())) {
                throw new ValidationException("Un candidat au permis A1 ne passe pas l'épreuve de circulation.");
            }
            if (!candidat.isCodeObtenu()) {
                throw new ValidationException("Le candidat doit d'abord réussir l'examen du Code avant la Circulation.");
            }
            if (!codeValide) {
                throw new ValidationException("La validité du Code (15 mois) a expiré. Le candidat doit repasser le Code.");
            }
            if (candidat.isCirculationObtenue()) {
                throw new ValidationException("Ce candidat a déjà réussi l'épreuve de Circulation.");
            }
            int echecs = examenDAO.countByCandidatAndTypeAndResultat(e.getCandidatId(), "CIRCULATION", "ECHOUE");
            if (echecs >= MAX_CIRCULATION) {
                throw new ValidationException("Maximum " + MAX_CIRCULATION + " tentatives de circulation atteint. Le code doit être repassé.");
            }
        } else if ("MANOEUVRES".equals(e.getType())) {
            if ("A1".equals(candidat.getTypePermis())) {
                throw new ValidationException("Un candidat au permis A1 ne passe pas l'épreuve de manœuvres.");
            }
            if (!candidat.isCirculationObtenue()) {
                throw new ValidationException("Le candidat doit d'abord réussir l'épreuve de Circulation avant les Manœuvres.");
            }
            if (candidat.isManoeuvresObtenues()) {
                throw new ValidationException("Ce candidat a déjà réussi l'épreuve de Manœuvres.");
            }
            int echecs = examenDAO.countByCandidatAndTypeAndResultat(e.getCandidatId(), "MANOEUVRES", "ECHOUE");
            if (echecs >= MAX_MANOEUVRE) {
                throw new ValidationException("Maximum " + MAX_MANOEUVRE + " tentatives de manœuvres atteint. La circulation doit être repassée.");
            }
        }

        int tentatives = examenDAO.countByCandidatAndType(e.getCandidatId(), e.getType());
        e.setNumeroTentative(tentatives + 1);
        e.setResultat("EN_ATTENTE");
        examenDAO.create(e);
    }

    public void update(Long id, Examen e) {
        Examen existant = getById(id);
        e.setCandidatId(existant.getCandidatId());
        e.setType(existant.getType());
        e.setNumeroTentative(existant.getNumeroTentative());
        e.setId(id);

        if (e.getDateExamen() == null) throw new ValidationException("La date d'examen est obligatoire.");
        if (e.getResultat() == null || !RESULTATS.contains(e.getResultat()))
            throw new ValidationException("Résultat invalide.");

        boolean nouveauEchec = !"ECHOUE".equals(existant.getResultat()) && "ECHOUE".equals(e.getResultat());
        boolean nouveauReussi = !"REUSSI".equals(existant.getResultat()) && "REUSSI".equals(e.getResultat());

        examenDAO.update(e);

        if (nouveauEchec) appliquerRegleEchec(e);
        if (nouveauReussi) appliquerReussite(e);
    }

    public void delete(Long id) {
        getById(id);
        examenDAO.delete(id);
    }

    private void appliquerRegleEchec(Examen e) {
        Candidat c = candidatDAO.findById(e.getCandidatId());
        if (c == null) return;

        if ("CIRCULATION".equals(e.getType())) {
            int echecs = examenDAO.countByCandidatAndTypeAndResultat(e.getCandidatId(), "CIRCULATION", "ECHOUE");
            if (echecs >= MAX_CIRCULATION) {
                c.setCodeObtenu(false);
                c.setDateValiditeCode(null);
                c.setStatutFormation("EN_COURS");
                candidatDAO.update(c);
                throw new ValidationException("Échec n°" + echecs + " en circulation : le Code est annulé et doit être repassé.");
            }
        }
        if ("MANOEUVRES".equals(e.getType())) {
            int echecs = examenDAO.countByCandidatAndTypeAndResultat(e.getCandidatId(), "MANOEUVRES", "ECHOUE");
            if (echecs >= MAX_MANOEUVRE) {
                c.setCirculationObtenue(false);
                c.setStatutFormation("EN_COURS");
                candidatDAO.update(c);
                throw new ValidationException("Échec n°" + echecs + " aux manœuvres : la Circulation est annulée et doit être repassée.");
            }
        }
    }

    private void appliquerReussite(Examen e) {
        Candidat c = candidatDAO.findById(e.getCandidatId());
        if (c == null) return;

        if ("CODE".equals(e.getType())) {
            c.setCodeObtenu(true);
            c.setDateValiditeCode(e.getDateExamen().plusMonths(15));
            c.setStatutFormation("A1".equals(c.getTypePermis()) ? "TERMINEE" : "EN_COURS");
        } else if ("CIRCULATION".equals(e.getType())) {
            c.setCirculationObtenue(true);
            c.setStatutFormation("EN_COURS");
        } else if ("MANOEUVRES".equals(e.getType())) {
            c.setManoeuvresObtenues(true);
            c.setStatutFormation("TERMINEE");
        }
        candidatDAO.update(c);
    }
}