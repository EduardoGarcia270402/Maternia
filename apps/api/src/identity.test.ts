import test from 'node:test';
import assert from 'node:assert/strict';
import {validEcuadorId,validEmail} from './identity';
import {MailVerification} from './mail-verification';

test('cédula ecuatoriana natural valida provincia y dígito verificador',()=>{
 assert.equal(validEcuadorId('1710034065'),true);
 for(const value of ['1710034064','0010034065','2416034065','123','abcdefghij',null])assert.equal(validEcuadorId(value),false);
});
test('formato de correo',()=>{
 assert.equal(validEmail('jennifer@example.com'),true);
 for(const value of ['sin-arroba','a@b','a b@example.com',null])assert.equal(validEmail(value),false);
});
test('verificación exige desafío vigente y token',()=>{
 const mail=new MailVerification();
 assert.throws(()=>mail.verify('admin','a@example.com','123456'));
 assert.throws(()=>mail.consume('admin','a@example.com','token'));
});
