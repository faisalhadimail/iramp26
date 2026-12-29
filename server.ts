import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import {
  IRAMAP_BASE,
  checkMapPoint,
  getMapBoundaryOne,
  getMapFeatures,
  getMapStatus,
  resolveGoogleMapsUrl,
  reverseGeocodeCoords,
  searchAddressGeocode,
  searchMapBoundaries,
  syncMapData,
} from './lib/iramap.ts';
import {
  autocompleteLocation,
  getRegions,
  getRegisterPackages,
  getSettingValue,
  submitWaLog,
} from './lib/iraRegister.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, source: IRAMAP_BASE });
  });

  app.get('/api/map/status', async (_req: Request, res: Response) => {
    try {
      const result = await getMapStatus();
      res.status(result.status).json(result.data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal terhubung ke IRAMap';
      res.status(502).json({ ok: false, error: message });
    }
  });

  app.post('/api/map/sync', async (_req: Request, res: Response) => {
    try {
      const result = await syncMapData();
      res.status(result.status).json(result.data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal sinkronisasi data IRAMap';
      res.status(502).json({ ok: false, error: message });
    }
  });

  app.get('/api/map/features', async (req: Request, res: Response) => {
    try {
      const bbox = String(req.query.bbox || '');
      const zoom = String(req.query.zoom || '10');
      if (!bbox) {
        res.status(400).json({ ok: false, error: 'Parameter bbox wajib diisi.' });
        return;
      }
      const result = await getMapFeatures(bbox, zoom);
      res.status(result.status).json(result.data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memuat poligon area';
      res.status(502).json({ ok: false, error: message });
    }
  });

  app.get('/api/map/search', async (req: Request, res: Response) => {
    try {
      const q = String(req.query.q || '').trim();
      if (!q) {
        res.json({ ok: true, results: [] });
        return;
      }
      const result = await searchMapBoundaries(q);
      res.status(result.status).json(result.data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal mencari boundary';
      res.status(502).json({ ok: false, error: message });
    }
  });

  app.get('/api/map/one', async (req: Request, res: Response) => {
    try {
      const id = String(req.query.id || '').trim();
      if (!id) {
        res.status(400).json({ ok: false, error: 'Parameter id wajib diisi.' });
        return;
      }
      const result = await getMapBoundaryOne(id);
      res.status(result.status).json(result.data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal mengambil detail boundary';
      res.status(502).json({ ok: false, error: message });
    }
  });

  app.get('/api/map/point', async (req: Request, res: Response) => {
    try {
      const latNum = Number(String(req.query.lat || '').trim());
      const lngNum = Number(String(req.query.lng || '').trim());
      if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
        res.status(400).json({ ok: false, error: 'Koordinat latitude dan longitude tidak valid.' });
        return;
      }
      const result = await checkMapPoint(latNum, lngNum);
      res.status(result.status).json(result.data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memeriksa coverage koordinat';
      res.status(502).json({ ok: false, error: message });
    }
  });

  app.get('/api/geocode', async (req: Request, res: Response) => {
    try {
      const q = String(req.query.q || '').trim();
      if (q.length < 3) {
        res.json({ ok: true, results: [] });
        return;
      }
      const result = await searchAddressGeocode(q);
      res.status(result.status).json(result.data);
    } catch {
      res.status(502).json({ ok: false, error: 'Gagal mencari alamat.' });
    }
  });

  app.get('/api/reverse-geocode', async (req: Request, res: Response) => {
    try {
      const lat = Number(req.query.lat);
      const lng = Number(req.query.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        res.status(400).json({ ok: false, error: 'Koordinat tidak valid.' });
        return;
      }
      const result = await reverseGeocodeCoords(lat, lng);
      res.status(result.status).json(result.data);
    } catch {
      res.json({ ok: true, address: '' });
    }
  });

  app.get('/api/resolve-maps-link', async (req: Request, res: Response) => {
    try {
      const url = String(req.query.url || '').trim();
      if (!url) {
        res.status(400).json({ ok: false, error: 'Parameter url wajib diisi.' });
        return;
      }
      const result = await resolveGoogleMapsUrl(url);
      res.status(result.status).json(result.data);
    } catch {
      res.status(502).json({
        ok: false,
        error: 'Gagal membaca link Google Maps. Silakan salin koordinatnya langsung.',
      });
    }
  });

  app.get('/api/ira/packages', async (_req: Request, res: Response) => {
    try {
      const result = await getRegisterPackages();
      res.status(result.status).json(result.data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memuat daftar paket.';
      res.status(502).json({ ok: false, error: message });
    }
  });

  app.get('/api/ira/setting', async (req: Request, res: Response) => {
    try {
      const key = String(req.query.key || '').trim();
      const result = await getSettingValue(key);
      res.status(result.status).json(result.data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal mengambil pengaturan.';
      res.status(502).json({ ok: false, error: message });
    }
  });

  app.get('/api/ira/regions', async (req: Request, res: Response) => {
    try {
      const level = String(req.query.level || '').trim();
      const parentId = String(req.query.parentId || '').trim();
      const result = await getRegions(level, parentId);
      res.status(result.status).json(result.data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memuat daftar wilayah.';
      res.status(502).json({ ok: false, error: message });
    }
  });

  app.post('/api/ira/autocomplete', async (req: Request, res: Response) => {
    try {
      const result = await autocompleteLocation(req.body || {});
      res.status(result.status).json(result.data);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal mendapatkan rekomendasi alamat.';
      res.status(502).json({ ok: false, message });
    }
  });

  app.post('/api/ira/wa-log', async (req: Request, res: Response) => {
    try {
      const result = await submitWaLog(req.body || {});
      res.status(result.status).json(result.data);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal menyimpan pendaftaran ke server.';
      res.status(502).json({ ok: false, message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IRAMap server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
