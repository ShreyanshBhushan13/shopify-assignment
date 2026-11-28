import express from 'express';
import { connectStore, listStores } from '../services/storeService.js';

const router = express.Router();

router.get('/', (_req, res, next) => {
  try {
    res.json({ stores: listStores() });
  } catch (err) {
    next(err);
  }
});

router.post('/connect', (req, res, next) => {
  try {
    const store = connectStore(req.body || {});
    res.status(201).json({ store });
  } catch (err) {
    next(err);
  }
});

export default router;
