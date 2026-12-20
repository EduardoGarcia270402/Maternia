import React from 'react';
import {describe,it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {ClinicalFlow} from './ClinicalFlow';
afterEach(cleanup);
describe('selecciones clínicas',()=>{
 it('ofrece solo reglas aprobadas compatibles con el episodio y fecha',async()=>{
  const api=vi.fn(async(path:string)=>path.startsWith('/patients/')?{episodes:[{id:'e',type:'PLANIFICACION',active:true,inputs:{method:'Mensual',referenceDate:'2026-05-01'}}]}:
   path==='/rules'?[{id:'r',type:'PLANIFICACION',method:'Mensual',approvedBy:'o',version:1,intervalDays:30,validFrom:'2026-01-01'},
    {id:'wrong',type:'EMBARAZO',approvedBy:'o',validFrom:'2026-01-01'},{id:'draft',type:'PLANIFICACION',method:'Mensual',validFrom:'2026-01-01'}]:[]);
  render(<ClinicalFlow page="Seguimiento" patients={[{id:'p',name:'Paciente A',identifier:'P001'}]} api={api} refresh={vi.fn()} notify={vi.fn()}/>);
  fireEvent.change(screen.getByLabelText(/Paciente/),{target:{value:'p'}});
  await waitFor(()=>expect(screen.getByText(/Planificación · Mensual/)).toBeTruthy());
  fireEvent.change(screen.getByLabelText(/Episodio/),{target:{value:'e'}});
  const rules=screen.getByLabelText(/Regla aprobada/) as HTMLSelectElement;
  expect([...rules.options].map(o=>o.value)).toEqual(['','r']);
  expect((screen.getByLabelText(/Fecha de referencia/) as HTMLInputElement).value).toBe('2026-05-01');
 });
});
