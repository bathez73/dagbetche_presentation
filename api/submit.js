'use strict';
const {configured,verifyChallenge} = require('./_challenge');
const {save} = require('./_firestore');
const schemas = require('./schema.json');

function validateAnswers(survey, answers) {
  const schema = schemas[survey];
  if (!schema || !answers || typeof answers !== 'object' || Array.isArray(answers)) return null;
  if (Object.keys(answers).length !== Object.keys(schema).length) return null;
  const normalized = {};
  for (const [key, rule] of Object.entries(schema)) {
    if (!Object.prototype.hasOwnProperty.call(answers,key)) return null;
    const value = answers[key];
    if (rule.type === 'text') {
      if (typeof value !== 'string') return null;
      const trimmed = value.trim();
      if (trimmed.length > rule.max) return null;
      // Prevent unintentional contact identifiers in public research free text.
      if (/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(trimmed) || /(?:\+?\d[\s.\-()]*){8,}/.test(trimmed)) return null;
      normalized[key] = trimmed;
    } else if (rule.type === 'single') {
      if (typeof value !== 'string' || (value !== '' && !rule.allowed.includes(value))) return null;
      normalized[key] = value;
    } else if (rule.type === 'multi') {
      if (!Array.isArray(value) || value.length > rule.allowed.length) return null;
      if (new Set(value).size !== value.length || !value.every(v => typeof v === 'string' && rule.allowed.includes(v))) return null;
      normalized[key] = value;
    } else return null;
  }
  if (!Object.values(normalized).some(value => Array.isArray(value) ? value.length > 0 : value !== '')) return null;
  return normalized;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options','nosniff');
  if (req.method !== 'POST') {res.setHeader('Allow','POST');return res.status(405).json({saved:false,message:'Méthode refusée'});}
  if (!configured()) return res.status(503).json({saved:false,message:'Collecte temporairement indisponible'});
  const allowedOrigin = process.env.ALLOWED_ORIGIN || 'https://dagbetche.vercel.app';
  if (req.headers.origin !== allowedOrigin) return res.status(403).json({saved:false,message:'Origine non autorisée'});
  if (!String(req.headers['content-type'] || '').startsWith('application/json')) return res.status(415).json({saved:false,message:'Format invalide'});
  if (Number(req.headers['content-length'] || 0) > 30000) return res.status(413).json({saved:false,message:'Réponse trop volumineuse'});
  let body = req.body;
  try { if (typeof body === 'string') body = JSON.parse(body); } catch {return res.status(400).json({saved:false,message:'Données invalides'});}
  if (!body || typeof body !== 'object' || Array.isArray(body) || !['jeunes','pros'].includes(body.survey) || body.website !== '' ||
      body.ageConfirmed !== true || body.consent !== true) return res.status(400).json({saved:false,message:'Données ou consentement invalides'});
  const answers = validateAnswers(body.survey, body.answers);
  if (!answers) return res.status(400).json({saved:false,message:'Réponses incomplètes ou invalides'});
  try {
    const human = verifyChallenge(body.survey,body.challenge,body.captcha);
    if (!human) return res.status(403).json({saved:false,message:'Vérification anti-abus refusée'});
    const collection = body.survey === 'jeunes' ? 'enquete_jeunes' : 'enquete_professionnels';
    const test = Object.values(answers).includes('TEST - EXCLURE DE L ETUDE');
    await save(collection,body.challenge.split('.')[2],answers,test);
    return res.status(201).json({saved:true,test});
  } catch (err) {
    // Do not log answers, authorization headers, user IP or sensitive request body.
    console.error('survey_submission_failed',err?.code || 'internal_error');
    return res.status(503).json({saved:false,message:'Enregistrement indisponible. Veuillez réessayer.'});
  }
};
