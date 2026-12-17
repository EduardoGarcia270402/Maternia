import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Role } from '@prisma/client';
import { ForbiddenException } from '@nestjs/common';
import { Service } from './service';
test('role restrictions reject technical access to clinical operations',()=>{
 const s=new Service();
 assert.doesNotThrow(()=>s.requireRole(Role.OBSTETRA,[Role.OBSTETRA]));
 assert.doesNotThrow(()=>s.requireRole(Role.ENFERMERIA,[Role.OBSTETRA,Role.ENFERMERIA]));
 assert.throws(()=>s.requireRole(Role.ADMIN_TECNICO,[Role.OBSTETRA,Role.ENFERMERIA]),ForbiddenException);
 assert.throws(()=>s.requireRole(Role.ENFERMERIA,[Role.OBSTETRA]),ForbiddenException);
 void s.db.$disconnect();
});
