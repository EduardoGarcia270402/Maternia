import {describe,it,expect} from 'vitest';
import {landingPage,rolePages,formatClinicalDate} from './access';
describe('navegación por perfil',()=>{
 it.each([['ADMIN_TECNICO','Usuarios'],['ENFERMERIA','Pacientes'],['OBSTETRA','Panel']])('inicio de %s', (role,page)=>{
  expect(landingPage(role)).toBe(page);
  expect(rolePages(role)).toContain(page);
 });
 it('limita las secciones por perfil',()=>{
  expect(rolePages('ADMIN_TECNICO')).not.toContain('Historia');
  expect(rolePages('ENFERMERIA')).not.toContain('Reglas');
  expect(rolePages('OBSTETRA')).not.toContain('Usuarios');
  expect(rolePages('DESCONOCIDO')).toEqual([]);
 });
});
describe('fechas clínicas',()=>{
 it('maneja fechas válidas, vacías e inválidas',()=>{
  expect(formatClinicalDate('2026-12-16')).toContain('2026');
  expect(formatClinicalDate('')).toBe('—');
  expect(formatClinicalDate('inválida')).toBe('—');
 });
});
