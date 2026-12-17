'use strict';
const {configured,mint} = require('./_challenge');
module.exports = (req,res) => {
  res.setHeader('Cache-Control','no-store, max-age=0');
  if (req.method !== 'GET') return res.status(405).json({enabled:false});
  if (!configured()) return res.status(200).json({enabled:false});
  const survey = req.query.survey;
  if (!survey) return res.status(200).json({enabled:true});
  if (!['jeunes','pros'].includes(survey)) return res.status(400).json({enabled:false});
  return res.status(200).json({enabled:true,...mint(survey)});
};
