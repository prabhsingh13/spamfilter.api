import { Router } from 'express';
import { sanitizeUsername } from '../lib/upstream.js';

/**
 * Builds the /api router. `checkProfile` is injectable so tests can stub the
 * upstream provider.
 */
export function makeApiRouter(checkProfile) {
  const router = Router();

  router.get('/checkProfile', async (req, res) => {
    const username = sanitizeUsername(req.query.username);
    if (!username) {
      return res.status(400).json({ error: 'Invalid username' });
    }

    const result = await checkProfile(username);
    if (result.code === 200) {
      return res.status(200).json({ data: result.data });
    }
    return res.status(result.code).json({ error: result.error });
  });

  router.use((req, res) => res.status(404).json({ error: 'Not found' }));

  return router;
}
