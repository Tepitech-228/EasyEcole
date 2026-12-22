import express from "express"

import CursusApprenantController from "../controllers/CursusApprenantController"
import Authenticate from "../../../core/middlewares/Authenticate";
import { AuthInstitution } from "../../../core/middlewares/AuthInstitution";
import { AuthPilotagePedagogique } from "../../../core/middlewares/AuthPilotagePedagogique";
import CheckPermission from "../../../core/middlewares/CheckPermission";

const router = express.Router()

/**
 * @openapi
 * /inscription/cursusApprenant:
 *   get:
 *     tags: [Cursus Apprenant]
 *     summary: Liste tous les cursus apprenant
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Liste des cursus apprenant
 */
router
    .get('/', CursusApprenantController.getAllCursusApprenant)

/**
 * @openapi
 * /inscription/cursusApprenant:
 *   post:
 *     tags: [Cursus Apprenant]
 *     summary: Crée un nouveau cursus apprenant
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       201:
 *         description: Cursus apprenant créé
 */
    .post('/', [AuthInstitution, CheckPermission('action.inscription.cursus.creer')], CursusApprenantController.createCursusApprenant)

/**
 * @openapi
 * /inscription/cursusApprenant/cours:
 *   get:
 *     tags: [Cursus Apprenant]
 *     summary: Récupère les cours choisis de l'apprenant connecté (sans id, filtré par token)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Cours choisis du cursus de l'apprenant connecté
 *       403:
 *         description: Réservé aux apprenants
 */
    .get('/cours', CursusApprenantController.getCoursChoisisCursusApprenant)

/**
 * @openapi
 * /inscription/cursusApprenant/statistics/count:
 *   get:
 *     tags: [Cursus Apprenant]
 *     summary: Compte le nombre de cursus apprenant
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Nombre de cursus apprenant
 */
    .get('/statistics/count', [AuthInstitution], CursusApprenantController.getCount)
    .get('/mon-suivi/statuts-cours', [Authenticate], CursusApprenantController.getStatutsCours)

/**
 * @openapi
 * /inscription/cursusApprenant/reaffectation/etudiants:
 *   get:
 *     tags: [Cursus Apprenant]
 *     summary: Liste les étudiants du site actif avec leur cursus le plus récent, s'il existe
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Étudiants paginés, cursus facultatif
 */
    .get(
        '/reaffectation/etudiants',
        [AuthPilotagePedagogique, CheckPermission('action.inscription.cursus.modifier')],
        CursusApprenantController.getEtudiantsPourReaffectation
    )

/**
 * @openapi
 * /inscription/cursusApprenant/{id}:
 *   get:
 *     tags: [Cursus Apprenant]
 *     summary: Récupère un cursus apprenant par ID
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Cursus apprenant trouvé
 */
    .get('/:id', CursusApprenantController.getCursusApprenant)

/**
 * @openapi
 * /inscription/cursusApprenant/{id}/cours:
 *   get:
 *     tags: [Cursus Apprenant]
 *     summary: Récupère les cours choisis d'un cursus apprenant
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Cours choisis du cursus apprenant
 */
    .get('/:id/cours', CursusApprenantController.getCoursChoisisCursusApprenant)

/**
 * @openapi
 * /inscription/cursusApprenant/{id}:
 *   put:
 *     tags: [Cursus Apprenant]
 *     summary: Met à jour un cursus apprenant
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Cursus apprenant mis à jour
 */
    .put('/:id', [AuthInstitution, CheckPermission('action.inscription.cursus.modifier')], CursusApprenantController.updateCursusApprenant)

/**
 * @openapi
 * /inscription/cursusApprenant/{id}/reaffectation:
 *   patch:
 *     tags: [Cursus Apprenant]
 *     summary: Réaffecte la filière et/ou le niveau d'un cursus actif
 *     description: Un changement de cycle doit conserver ou fournir un niveau compatible; le niveau ne peut être modifié que si une demande d'inscription est liée au cursus.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               parcoursId:
 *                 type: integer
 *               niveauEtudeId:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Cursus mis à jour
 *       400:
 *         description: Modification invalide ou niveau sans demande d'inscription
 */
    .patch('/:id/reaffectation', [AuthPilotagePedagogique, CheckPermission('action.inscription.cursus.modifier')], CursusApprenantController.reaffecterFiliere)

/**
 * @openapi
 * /inscription/cursusApprenant/{id}:
 *   delete:
 *     tags: [Cursus Apprenant]
 *     summary: Supprime un cursus apprenant
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Cursus apprenant supprimé
 */
    .delete('/:id', [AuthInstitution, CheckPermission('action.inscription.cursus.supprimer')], CursusApprenantController.deleteCursusApprenant)

export default router