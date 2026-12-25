const crypto = require('crypto');

const PRIVATE_KEY = `-----BEGIN PRIVATE KEY-----
MIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQDXZEPurmAo39x9
HSNhoA2HddmZksokLuG8dPpBN4MZ/ZNx1fLkTJ0oKwW9ZqjEJx/J9LwE0WQDYo65
XH0Cd+qRxnfRiK0IyknQMjgrMD+xCrDk0EL4TL0AUSU/lJfWqBWMLgnpRIoXxDdI
gN6PInSZ7KlTBJ8yZ7/VTe8u/hgg7vrDmN2EAzTBup+K7ySc2oGZj7g3gtJz9qcZ
p2JCSA5TXUgjy8/PlSrLPr5pGzplrAqocXXB8Yi+He5oSzG3VXvDrN5yA/MnYvt6
q06eblHJcdc+3EtGc1zFbGdV/4R0cayAp5WxJRa8tc3hMjFEmZt4y6DpYh2t9BLA
leAfM6/JAgMBAAECggEAAl9SgjlTH3rLu722QI0vPkvgKtlbjEd56VtOev5ossDA
vtMQ8E50Yqy1TPnpp54YswmU3TwN18heSGYKOHHoAwAGcifeZAePsDvas4W+Bdis
zHBgycmqlpYjjLjkbT2qXcIPY42Didx5kWezS9dLensz/ZFCTEn+lROygTgqPYlE
dbisEuRFs6Ntl0vvOMmOxMQLJEtnT8Jekhx7lXtkDci4EogAb9UIwh5WjPfwosgg
HTEvIVyAgZlSb9oFZ5ylv1aMo1YbGxEc8xDAxSpuT/GGHGJKLEGYBhdGwXwaFf4N
E/nmWpa4ENEMjm/+fOG+hEVLFWMgCP409pylttxWQQKBgQD2W65WSD5FDCCsINuJ
3O4q914SfByG1nwB/MNq+lbn9LgDpEMkLJ5O0dlbLeicwFmFxO5rbgAfw0ZUUx02
/5/5Y7zNQ+BKcpSxLXL2B9k3OVtB5DwwleGryaHIZXCfvFfoGEwm6FHw43EkW8j6
i+AHTtW3es6amU3EgLoSTcFFmQKBgQDf0lL8qPBKAAhI3XKlEv11yZFgkrd5IVh7
NiuJWeuFl0sPNidUZFG8iIX0pfORoI9hA+p8CXpped5i/atRNKV7SW4nkFnDmT4e
QuwncESL3BnfzftZF56JbvJ0lZTHfGlNeJ6zHkUsR2f+wr96298W918tV83wY9Qh
ZBy1Od+5sQKBgCz+B3Pok77GfT0SbyXZfIHKVZroockaaOFwCTyDZdXNAsJfgIed
wnfAqYKWetIN6wucMLLcDxe98R07ZK2Dt/Ky/Ws7hz3xeSh2lXVLb6c/SWRaS4fQ
B7v5Ahv4Mr5phmBz94xvh2+ICkTKooTngM203yE4Q31GnEZUACeRnceZAoGBANXD
in7E2rnSThdJaLU/7dMRMEeL2K9XqaoDkpEb0FVGqeldTzLKnUXzHf0KghYTwtxl
YQ4V/1O9kSf6HiTwoxuchhhDRXgKY8mDIQiJsO3iyNN3Zxcv97pKvEWclvvvVqMn
EGsB/g7MJAas+TPdyrOkjsI/mfB9Z5x8gO6U15gBAoGBAMVukUrJlZI4Yo2KLnZV
7QmFljjxsArLXPVZMS0OtpVoSs4qI170uW4GxdNOCp1hcBpwGGhojyUMcPuCWnuM
4inUoVWdb1ggkNp7rEckWr8nrlW3XHxzhbkTn3imH5VomP8KzaM4Iu8jdO1fBzxW
k8qCOf1XswAC6jZY5uYFEsrN
-----END PRIVATE KEY-----`;

function generateLicense(clientName, expirationDate, systemSignature = 'ANY') {
    const payload = {
        clientName,
        expirationDate, // YYYY-MM-DD
        systemSignature // Ties it to systemSignature or 'ANY'
    };

    // Sign payload
    const signer = crypto.createSign('SHA256');
    signer.update(JSON.stringify(payload));
    signer.end();

    const signature = signer.sign(PRIVATE_KEY, 'base64');
    
    // Combine into license key
    const licenseObj = { payload, signature };
    const licenseKey = Buffer.from(JSON.stringify(licenseObj)).toString('base64');
    return licenseKey;
}

// Example usage via command line
const args = process.argv.slice(2);
if (args.length < 2) {
    console.log('\nUsage: node generate_license.js "<Client Name>" "<Expiration Date: YYYY-MM-DD>" "[System Signature]"\n');
    console.log('Example: node generate_license.js "Dani Tech" "2027-08-14"\n');
    process.exit(0);
}

const name = args[0];
const exp = args[1];
const sig = args[2] || 'ANY';

const key = generateLicense(name, exp, sig);
console.log('\n================== GENERATED LICENSE KEY ==================\n');
console.log(key);
console.log('\n===========================================================\n');
