import { Empresa, nomeDaEmpresa } from '../services/empresas';

const chave = (nome: string) => nome.trim().toLocaleLowerCase('pt-BR');

/**
 * O nome de cada empresa na lista. Duas com o mesmo nome (a mesma planilha importada nas duas, por exemplo) ganham
 * o número, para dar para saber qual é qual: "Sicscon (empresa 1)" e "Sicscon (empresa 2)".
 */
export function rotulosDasEmpresas(empresas: Empresa[]): Map<number, string> {
    const vezes = new Map<string, number>();
    for (const e of empresas) vezes.set(chave(nomeDaEmpresa(e)), (vezes.get(chave(nomeDaEmpresa(e))) ?? 0) + 1);
    return new Map(empresas.map(e => {
        const nome = nomeDaEmpresa(e);
        return [e.numero, (vezes.get(chave(nome)) ?? 0) > 1 ? `${nome} (empresa ${e.numero})` : nome];
    }));
}
