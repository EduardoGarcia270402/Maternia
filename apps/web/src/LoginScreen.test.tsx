import React from 'react';
import {describe,it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {LoginScreen} from './LoginScreen';
afterEach(cleanup);
describe('acceso profesional',()=>{
 it('muestra campos requeridos y permite ver y ocultar contraseña',()=>{
  render(<LoginScreen busy={false} notice={null} onSubmit={vi.fn()}/>);
  expect(screen.getByRole('heading',{name:'Iniciar sesión'})).toBeTruthy();
  const password=screen.getByLabelText('Contraseña') as HTMLInputElement;
  expect(password.type).toBe('password');
  fireEvent.click(screen.getByRole('button',{name:'Mostrar contraseña'}));
  expect(password.type).toBe('text');
  fireEvent.click(screen.getByRole('button',{name:'Ocultar contraseña'}));
  expect(password.type).toBe('password');
  expect((screen.getByLabelText('Correo electrónico') as HTMLInputElement).required).toBe(true);
 });
 it('envía el formulario y representa el estado ocupado y avisos',()=>{
  const submit=vi.fn();
  const {rerender}=render(<LoginScreen busy={false} notice={<p>Mensaje</p>} onSubmit={submit}/>);
  fireEvent.submit(screen.getByRole('button',{name:'Ingresar al portal'}).closest('form')!);
  expect(submit).toHaveBeenCalledOnce();
  expect(screen.getByText('Mensaje')).toBeTruthy();
  rerender(<LoginScreen busy notice={null} onSubmit={submit}/>);
  expect((screen.getByRole('button',{name:'Ingresando…'}) as HTMLButtonElement).disabled).toBe(true);
 });
});
