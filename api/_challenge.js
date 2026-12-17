'use strict';
const {randomBytes, createHmac, timingSafeEqual} = require('node:crypto');

function configured() {
  return process.env.COLLECTE_ACTIVE === 'true' &&
    (process.env.CHALLENGE_SECRET || '').length >= 32 &&
    ['GCP_PROJECT_ID','GCP_PROJECT_NUMBER','GCP_SERVICE_ACCOUNT_EMAIL',
     'GCP_WORKLOAD_IDENTITY_POOL_ID','GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID']
      .every(k => Boolean(process.env[k]?.trim()));
}

function sign(payload, answer) {
  return createHmac('sha256', process.env.CHALLENGE_SECRET)
    .update(payload + ':' + answer.trim().toUpperCase()).digest();
}

function mint(survey) {
  const captcha = require('svg-captcha').create({
    size:5, noise:2, width:190, height:68, background:'#ffffff',
    charPreset:'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  });
  const payload = [survey,Date.now(),randomBytes(16).toString('hex')].join('.');
  return {
    image:'data:image/svg+xml;base64,' + Buffer.from(captcha.data).toString('base64'),
    token:payload + '.' + sign(payload, captcha.text).toString('hex')
  };
}

function verifyChallenge(survey, token, answer) {
  if (typeof token !== 'string' || typeof answer !== 'string' ||
      !/^[a-z0-9]{5}$/i.test(answer.trim()) ||
      !/^(jeunes|pros)\.\d{13}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(token)) return false;
  const [kind,time,nonce,mac] = token.split('.');
  const age = Date.now() - Number(time);
  return kind === survey && age >= 0 && age < 600000 &&
    timingSafeEqual(sign([kind,time,nonce].join('.'),answer),Buffer.from(mac,'hex'));
}
module.exports = {configured,mint,verifyChallenge};
