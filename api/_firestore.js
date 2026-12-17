'use strict';
async function request(url, options) {
  const response = await fetch(url,{...options,signal:AbortSignal.timeout(8000)});
  if (!response.ok) {
    const code = new URL(url).hostname + '_' + response.status;
    throw Object.assign(new Error(code),{code});
  }
  return response.json();
}

async function accessToken() {
  const {getVercelOidcToken} = await import('@vercel/oidc');
  const e = process.env;
  const audience = '//iam.googleapis.com/projects/'+e.GCP_PROJECT_NUMBER+
    '/locations/global/workloadIdentityPools/'+e.GCP_WORKLOAD_IDENTITY_POOL_ID+
    '/providers/'+e.GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID;
  const {access_token} = await request('https://sts.googleapis.com/v1/token',{
    method:'POST',body:new URLSearchParams({
      audience,grant_type:'urn:ietf:params:oauth:grant-type:token-exchange',
      requested_token_type:'urn:ietf:params:oauth:token-type:access_token',
      subject_token_type:'urn:ietf:params:oauth:token-type:jwt',
      subject_token:await getVercelOidcToken(),scope:'https://www.googleapis.com/auth/cloud-platform'
    })
  });
  const result = await request('https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/'+
    encodeURIComponent(e.GCP_SERVICE_ACCOUNT_EMAIL)+':generateAccessToken',{
    method:'POST',headers:{Authorization:'Bearer '+access_token,'Content-Type':'application/json'},
    body:JSON.stringify({scope:['https://www.googleapis.com/auth/datastore'],lifetime:'600s'})
  });
  return result.accessToken;
}

async function save(collection, id, answers, test) {
  const token = await accessToken();
  const fields = {};
  for (const [key,value] of Object.entries(answers)) {
    fields[key] = Array.isArray(value)
      ? {arrayValue:{values:value.map(stringValue=>({stringValue}))}}
      : {stringValue:value};
  }
  const now = Date.now();
  const doc = {fields:{
    answers:{mapValue:{fields}},
    submittedAt:{timestampValue:new Date(now).toISOString()},
    deleteAfter:{timestampValue:new Date(now+(test?3600000:90*86400000)).toISOString()},
    consentVersion:{stringValue:test?'TEST':'2026-10-27'},
    adultSelfDeclared:{booleanValue:!test},
    test:{booleanValue:test}
  }};
  // Create only. A challenge nonce can never overwrite an existing submission.
  const url = 'https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(process.env.GCP_PROJECT_ID)+
    '/databases/(default)/documents/'+collection+'?documentId='+id+'&mask.fieldPaths=test';
  const created = await request(url,{method:'POST',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(doc)});
  if (!created.createTime || !created.name?.endsWith('/'+collection+'/'+id) ||
      created.fields?.test?.booleanValue !== test) throw new Error('unconfirmed_write');
}
module.exports = {save};
