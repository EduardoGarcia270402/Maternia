import { useOutletContext } from 'react-router-dom';
import { Rol } from '@maternia/shared';
export interface FichaContexto { paciente: any; recargar: () => void; rol: Rol }
export const useFicha = () => useOutletContext<FichaContexto>();
