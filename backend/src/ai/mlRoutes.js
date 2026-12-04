
import express from 'express';
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const router = express.Router();

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const mlDir = path.resolve(currentDir, '../../../ml');

const pythonPath = path.join(
  mlDir,
  '.venv',
  'Scripts',
  'python.exe'
);

const predictScript = path.join(mlDir, 'predict.py');

router.post('/predict', (req, res) => {
  const {
    tasks_count,
    avg_duration,
    frequency,
    day_of_week
  } = req.body;

  const values = {
    tasks_count,
    avg_duration,
    frequency,
    day_of_week
  };

  const valid = Object.values(values).every(
    value => Number.isFinite(value)
  );

  if (!valid) {
    return res.status(400).json({
      success: false,
      error: 'All four fields must be valid numbers'
    });
  }

  const input = JSON.stringify(values);

  const python = spawn(pythonPath, [predictScript], {
    cwd: mlDir
  });

  let output = '';
  let errorOutput = '';

  python.stdout.on('data', chunk => {
    output += chunk.toString();
  });

  python.stderr.on('data', chunk => {
    errorOutput += chunk.toString();
  });

  python.on('error', error => {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  });

  python.on('close', code => {
    if (code !== 0) {
      return res.status(500).json({
        success: false,
        error: errorOutput || 'ML prediction failed'
      });
    }

    try {
      const prediction = JSON.parse(output);

      if (prediction.error) {
        return res.status(500).json({
          success: false,
          error: prediction.error
        });
      }

      return res.json({
        success: true,
        prediction
      });
    } catch {
      return res.status(500).json({
        success: false,
        error: 'Invalid response from ML model'
      });
    }
  });

  python.stdin.write(input);
  python.stdin.end();
});

export default router;
