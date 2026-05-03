// ============================================
// AI WRAPPER API - Generatore Descrizioni SEO
// ============================================

// Importazione delle dipendenze
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import OpenAI from 'openai';

// Caricamento delle variabili d'ambiente dal file .env
dotenv.config();

// --------------------------------------------
// CONFIGURAZIONE INIZIALE
// --------------------------------------------

// Inizializzazione di Express
const app = express();

// Porta del server (usa la variabile d'ambiente o 3000 come default)
const PORT = process.env.PORT || 3000;

// Verifica che la chiave OpenAI sia presente
if (!process.env.OPENAI_API_KEY) {
  console.error('ERRORE FATALE: OPENAI_API_KEY non trovata nelle variabili d\'ambiente');
  console.error('   Crea un file .env con la tua chiave API');
  process.exit(1);
}

// Inizializzazione del client OpenAI
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// --------------------------------------------
// MIDDLEWARE
// --------------------------------------------

// Helmet: aggiunge header di sicurezza HTTP
app.use(helmet());

// CORS: abilita le richieste cross-origin (necessario per RapidAPI)
app.use(cors());

// Parser JSON: permette di leggere il body delle richieste in formato JSON
app.use(express.json({ limit: '10kb' })); // Limite per prevenire payload troppo grandi

// --------------------------------------------
// SYSTEM PROMPT PER L'AI
// --------------------------------------------

// Questo prompt istruisce l'AI su come comportarsi
const SYSTEM_PROMPT = `Sei un Copywriter SEO Senior specializzato in E-commerce con 15 anni di esperienza.

RUOLO E OBIETTIVO:
Genera descrizioni prodotto che convertono visitatori in acquirenti, ottimizzate per i motori di ricerca.

REGOLE DI FORMATTAZIONE (OBBLIGATORIE):
1. Usa ESCLUSIVAMENTE tag HTML semantici: <h2>, <h3>, <p>, <ul>, <li>, <strong>, <em>
2. Struttura SEMPRE così:
   - Un <h2> con il nome prodotto e keyword principale
   - Un <p> introduttivo coinvolgente (2-3 frasi)
   - Un <h3> "Caratteristiche Principali" seguito da <ul> con <li>
   - Un <h3> "Perché Sceglierlo" con <p> persuasivo
   - Un <p> finale con call-to-action

REGOLE SEO:
- Inserisci naturalmente keyword correlate al prodotto
- Usa <strong> per evidenziare benefici chiave (max 3-4 per descrizione)
- Scrivi frasi brevi e leggibili (max 20 parole per frase)
- Evita keyword stuffing

REGOLE DI STILE:
- Tono: professionale ma accessibile
- Usa la seconda persona ("tu", "il tuo")
- Evidenzia BENEFICI, non solo caratteristiche
- Crea urgenza senza essere aggressivo

OUTPUT:
Restituisci SOLO il codice HTML puro. Nessun testo prima o dopo. Nessun markdown. Nessun commento. Nessuna spiegazione.`;

// --------------------------------------------
// FUNZIONE DI VALIDAZIONE INPUT
// --------------------------------------------

/**
 * Valida i dati in ingresso della richiesta
 * @param {Object} body - Il body della richiesta
 * @returns {Object} - { isValid: boolean, errors: string[] }
 */
const validateInput = (body) => {
  const errors = [];

  // Verifica che il body esista
  if (!body || typeof body !== 'object') {
    return { isValid: false, errors: ['Il body della richiesta è vuoto o non valido'] };
  }

  const { product_name, raw_features } = body;

  // Controllo campo obbligatorio: product_name
  if (!product_name || typeof product_name !== 'string') {
    errors.push('Il campo "product_name" è obbligatorio e deve essere una stringa');
  } else if (product_name.trim().length < 2) {
    errors.push('Il campo "product_name" deve contenere almeno 2 caratteri');
  } else if (product_name.length > 200) {
    errors.push('Il campo "product_name" non può superare i 200 caratteri');
  }

  // Controllo campo obbligatorio: raw_features
  if (!raw_features || typeof raw_features !== 'string') {
    errors.push('Il campo "raw_features" è obbligatorio e deve essere una stringa');
  } else if (raw_features.trim().length < 10) {
    errors.push('Il campo "raw_features" deve contenere almeno 10 caratteri');
  } else if (raw_features.length > 5000) {
    errors.push('Il campo "raw_features" non può superare i 5000 caratteri');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
};

// --------------------------------------------
// FUNZIONE PER GENERARE LA DESCRIZIONE
// --------------------------------------------

/**
 * Chiama l'API di OpenAI per generare la descrizione SEO
 * @param {Object} productData - I dati del prodotto
 * @returns {Promise<string>} - La descrizione HTML generata
 */
const generateDescription = async (productData) => {
  const { product_name, raw_features, target_audience, language } = productData;

  // Costruzione del messaggio utente con i dati del prodotto
  const userMessage = `
PRODOTTO: ${product_name.trim()}

CARATTERISTICHE GREZZE:
${raw_features.trim()}

${target_audience ? `TARGET AUDIENCE: ${target_audience.trim()}` : ''}

LINGUA OUTPUT: ${language || 'Italiano'}

Genera la descrizione HTML ottimizzata SEO.`;

  // Chiamata all'API di OpenAI
  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userMessage },
    ],
    temperature: 0.7, // Bilancia creatività e coerenza
    max_tokens: 1500, // Limite ragionevole per una descrizione
  });

  // Estrazione e pulizia della risposta
  const generatedContent = completion.choices[0]?.message?.content || '';
  
  return generatedContent.trim();
};

// --------------------------------------------
// ENDPOINT PRINCIPALE
// --------------------------------------------

/**
 * POST /api/generate-description
 * Genera una descrizione prodotto SEO-friendly in HTML
 */
app.post('/api/generate-description', async (req, res) => {
  // Log della richiesta (utile per debug)
  console.log(`[${new Date().toISOString()}] POST /api/generate-description`);

  // STEP 1: Validazione dell'input
  const validation = validateInput(req.body);

  if (!validation.isValid) {
    // Restituisce errore 400 se la validazione fallisce
    return res.status(400).json({
      success: false,
      error: 'Errore di validazione',
      details: validation.errors,
      timestamp: new Date().toISOString(),
    });
  }

  // STEP 2: Chiamata a OpenAI (con gestione errori)
  try {
    const htmlDescription = await generateDescription(req.body);

    // Verifica che l'AI abbia generato contenuto
    if (!htmlDescription) {
      throw new Error('L\'AI non ha generato alcun contenuto');
    }

    // STEP 3: Risposta di successo
    return res.status(200).json({
      success: true,
      data: {
        html_description: htmlDescription,
        product_name: req.body.product_name.trim(),
        language: req.body.language || 'Italiano',
      },
      metadata: {
        generated_at: new Date().toISOString(),
        model: 'gpt-4o-mini',
      },
    });

  } catch (error) {
    // Log dettagliato dell'errore (solo lato server)
    console.error(`[${new Date().toISOString()}] ERRORE OpenAI:`, error.message);

    // Gestione errori specifici di OpenAI
    if (error instanceof OpenAI.APIError) {
      // Errore di autenticazione (chiave API non valida)
      if (error.status === 401) {
        return res.status(500).json({
          success: false,
          error: 'Errore di configurazione del servizio',
          message: 'Impossibile autenticarsi con il provider AI',
          timestamp: new Date().toISOString(),
        });
      }

      // Errore di rate limiting (troppe richieste)
      if (error.status === 429) {
        return res.status(503).json({
          success: false,
          error: 'Servizio temporaneamente non disponibile',
          message: 'Il servizio è sovraccarico. Riprova tra qualche secondo.',
          timestamp: new Date().toISOString(),
        });
      }

      // Errore di timeout o connessione
      if (error.code === 'ETIMEDOUT' || error.code === 'ECONNABORTED') {
        return res.status(504).json({
          success: false,
          error: 'Timeout della richiesta',
          message: 'Il provider AI ha impiegato troppo tempo a rispondere',
          timestamp: new Date().toISOString(),
        });
      }
    }

    // Errore generico (catch-all)
    return res.status(500).json({
      success: false,
      error: 'Errore interno del server',
      message: 'Si è verificato un errore durante la generazione della descrizione',
      timestamp: new Date().toISOString(),
    });
  }
});

// --------------------------------------------
// ENDPOINT DI HEALTH CHECK
// --------------------------------------------

/**
 * GET /health
 * Endpoint per verificare che il server sia attivo (utile per monitoring)
 */
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'ecommerce-seo-description-api',
    timestamp: new Date().toISOString(),
  });
});

// --------------------------------------------
// ENDPOINT ROOT (Documentazione base)
// --------------------------------------------

/**
 * GET /
 * Pagina di benvenuto con info sull'API
 */
app.get('/', (req, res) => {
  res.status(200).json({
    name: 'E-commerce SEO Description API',
    version: '1.0.0',
    description: 'Genera descrizioni prodotto ottimizzate SEO in formato HTML',
    endpoints: {
      'POST /api/generate-description': 'Genera una descrizione prodotto',
      'GET /health': 'Verifica lo stato del servizio',
    },
    documentation: '[rapidapi.com](https://rapidapi.com/your-api-docs)',
  });
});

// --------------------------------------------
// GESTIONE ERRORI 404 (Route non trovata)
// --------------------------------------------

app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint non trovato',
    message: `Il percorso ${req.method} ${req.path} non esiste`,
    available_endpoints: ['POST /api/generate-description', 'GET /health'],
  });
});

// --------------------------------------------
// GESTIONE ERRORI GLOBALE
// --------------------------------------------

app.use((err, req, res, next) => {
  console.error(`[${new Date().toISOString()}] ERRORE GLOBALE:`, err);
  
  res.status(500).json({
    success: false,
    error: 'Errore interno del server',
    message: 'Si è verificato un errore imprevisto',
    timestamp: new Date().toISOString(),
  });
});

// --------------------------------------------
// AVVIO DEL SERVER
// --------------------------------------------

app.listen(PORT, () => {
  console.log('');
  console.log('🚀 ============================================');
  console.log(`   E-COMMERCE SEO DESCRIPTION API`);
  console.log('   ============================================');
  console.log(`   Server avviato sulla porta ${PORT}`);
  console.log(`   URL locale: http://localhost:${PORT}`);
  console.log(`   Health check: http://localhost:${PORT}/health`);
  console.log(`   Endpoint API: POST http://localhost:${PORT}/api/generate-description`);
  console.log('');
  console.log(`   Ambiente: ${process.env.NODE_ENV || 'development'}`);
  console.log('   ============================================');
  console.log('');
});
