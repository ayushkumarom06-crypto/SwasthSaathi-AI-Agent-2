import express from 'express';
import { getFactOfTheDay, getFunFact, getJoke } from '../tools/kbTools.js';

export function createCompanionRouter() {
  const router = express.Router();

  router.get('/fact-of-the-day', (_req, res) => {
    res.json(getFactOfTheDay());
  });

  router.get('/fact', (req, res) => {
    res.json(getFunFact({ category: String(req.query.category || '') }));
  });

  router.get('/joke', (_req, res) => {
    res.json(getJoke());
  });

  return router;
}
