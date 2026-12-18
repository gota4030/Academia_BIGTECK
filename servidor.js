const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORTA = 3000;
const HOST = "127.0.0.1";
const PASTA = __dirname;
const ARQUIVOS_PUBLICOS = {
    "/": { arquivo: "index.html", tipo: "text/html; charset=utf-8" },
    "/index.html": { arquivo: "index.html", tipo: "text/html; charset=utf-8" },
    "/style.css": { arquivo: "style.css", tipo: "text/css; charset=utf-8" },
    "/app.js": { arquivo: "app.js", tipo: "text/javascript; charset=utf-8" }
};

function enviarArquivo(resposta, arquivo, tipo, status = 200) {
    const caminho = path.join(PASTA, arquivo);
    try {
        const conteudo = fs.readFileSync(caminho);
        resposta.writeHead(status, {
            "Content-Type": tipo,
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store"
        });
        resposta.end(conteudo);
    } catch (erro) {
        console.error("Erro ao abrir arquivo:", caminho, erro.message);
        resposta.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
        resposta.end("Não foi possível carregar esta página.");
    }
}

function carregarEstudantes() {
    const caminho = path.join(PASTA, "dados", "matriculas.json");
    const texto = fs.readFileSync(caminho, "utf-8");
    const estudantes = JSON.parse(texto);
    if (!Array.isArray(estudantes)) {
        throw new Error("O arquivo matriculas.json precisa conter uma lista de alunos.");
    }
    return estudantes;
}

function autenticar(matricula, senha) {
    const estudantes = carregarEstudantes();
    return estudantes.find((aluno) =>
        String(aluno.matricula).toLowerCase() === String(matricula).trim().toLowerCase() &&
        aluno.senha === senha
    ) || null;
}

function escaparHTML(valor) {
    return String(valor ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

function numeroSeguro(valor) {
    const numero = Number(valor);
    return Number.isFinite(numero) && numero >= 0 ? numero : 0;
}

function gerarLinhasExercicios(exercicios) {
    if (!Array.isArray(exercicios) || exercicios.length === 0) {
        return '<tr><td colspan="4">Nenhum exercício cadastrado.</td></tr>';
    }

    return exercicios.map((exercicio, indice) => {
        const nome = escaparHTML(exercicio.exercicio || `Exercício ${indice + 1}`);
        const series = exercicio.series !== undefined
            ? `${numeroSeguro(exercicio.series)} série(s)`
            : "—";
        const repeticoes = exercicio.repeticoes !== undefined
            ? `${numeroSeguro(exercicio.repeticoes)} repetições`
            : "—";
        const duracao = exercicio.minutos !== undefined
            ? `${numeroSeguro(exercicio.minutos)} minuto(s)`
            : "—";

        return `<tr>
            <td>${nome}</td>
            <td>${series}</td>
            <td>${repeticoes}</td>
            <td>${duracao}</td>
        </tr>`;
    }).join("");
}

function gerarPortal(estudante) {
    const exercicios = Array.isArray(estudante.exercicios) ? estudante.exercicios : [];
    const totalExercicios = exercicios.length;
    const totalSeries = exercicios.reduce((total, item) => total + numeroSeguro(item.series), 0);
    const totalMinutos = exercicios.reduce((total, item) => total + numeroSeguro(item.minutos), 0);

    let html = fs.readFileSync(path.join(PASTA, "paginas", "portal.html"), "utf-8");
    const substituicoes = {
        "{{NOME}}": escaparHTML(estudante.nome || "Aluno"),
        "{{MATRICULA}}": escaparHTML(estudante.matricula || ""),
        "{{FOCO}}": escaparHTML(estudante.foco || "Não informado"),
        "{{TREINO}}": escaparHTML(estudante.treino || "Não informado"),
        "{{TOTAL_EXERCICIOS}}": String(totalExercicios),
        "{{TOTAL_SERIES}}": String(totalSeries),
        "{{TOTAL_MINUTOS}}": String(totalMinutos),
        "{{EXERCICIOS}}": gerarLinhasExercicios(exercicios)
    };

    for (const [marcador, valor] of Object.entries(substituicoes)) {
        html = html.replaceAll(marcador, valor);
    }
    return html;
}

function processarLogin(requisicao, resposta) {
    let dados = "";
    requisicao.setEncoding("utf8");

    requisicao.on("data", (parte) => {
        dados += parte;
        if (dados.length > 10000) {
            resposta.writeHead(413, { "Content-Type": "text/plain; charset=utf-8" });
            resposta.end("Dados do formulário muito grandes.");
            requisicao.destroy();
        }
    });

    requisicao.on("end", () => {
        if (resposta.writableEnded) return;
        try {
            const formulario = new URLSearchParams(dados);
            const matricula = formulario.get("matricula") || "";
            const senha = formulario.get("senha") || "";
            const aluno = autenticar(matricula, senha);

            if (!aluno) {
                console.log("Tentativa de acesso negada.");
                enviarArquivo(resposta, "paginas/erro.html", "text/html; charset=utf-8", 401);
                return;
            }

            console.log("Acesso autorizado:", aluno.matricula);
            const html = gerarPortal(aluno);
            resposta.writeHead(200, {
                "Content-Type": "text/html; charset=utf-8",
                "Cache-Control": "no-store",
                "X-Content-Type-Options": "nosniff"
            });
            resposta.end(html);
        } catch (erro) {
            console.error("Erro durante o login:", erro.message);
            resposta.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
            resposta.end("Erro interno. Verifique os dados da academia e tente novamente.");
        }
    });
}

const servidor = http.createServer((requisicao, resposta) => {
    const url = new URL(requisicao.url, `http://${requisicao.headers.host || `${HOST}:${PORTA}`}`);

    if (requisicao.method === "GET") {
        const recurso = ARQUIVOS_PUBLICOS[url.pathname];
        if (recurso) {
            enviarArquivo(resposta, recurso.arquivo, recurso.tipo);
            return;
        }
    }

    if (requisicao.method === "POST" && url.pathname === "/login") {
        processarLogin(requisicao, resposta);
        return;
    }

    resposta.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    resposta.end("Página não encontrada.");
});

servidor.listen(3000, "0.0.0.0");
    console.log("Servidor iniciado em http://localhost:3000");
