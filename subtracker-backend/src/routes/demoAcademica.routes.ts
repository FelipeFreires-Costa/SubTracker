import { Router } from 'express';
import DemoAcademicaController from '../controllers/demoAcademica.controller';

const router = Router();

router.post('/demo-academica/gerar', DemoAcademicaController.gerar);
router.post('/demo-academica/executar', DemoAcademicaController.executar);
router.get('/demo-academica/metricas', DemoAcademicaController.metricas);

export default router;
