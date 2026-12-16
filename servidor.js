const http = require("node:http");
const fs = require("node:fs");

function enviarArquivo(resposta, arquivo, tipo, status = 200) {
    const conteudo = fs.readFileSync(__dirname + "/" + arquivo);
    resposta.writeHead(status, { "Content-Type": tipo });
    resposta.end(conteudo);
}

function carregarAlunos() {
    const texto = fs.readFileSync(
        __dirname + "/dados/matriculas.json", "utf-8"
    );
    return JSON.parse(texto);
}

function autenticar(matricula, senha) {
    const alunos = carregarAlunos();

    for (let i = 0; i < alunos.length; i++) {
        const aluno = alunos[i];

        if (aluno.matricula === matricula && aluno.senha === senha) {
            return aluno;
        }
    }

    return null;
}

function escaparHTML(valor) {
    return String(valor)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

function gerarPortal(aluno) {
    let linhas = "";
    let totalSeries = 0;
    let totalMinutos = 0;
    const exercicios = aluno.exercicios;

    for (let i = 0; i < exercicios.length; i++) {
        const exercicio = exercicios[i];

        let series = "—";
        let repeticoes = "—";
        let minutos = "—";
        let quantidadeSeries = 0;
        let classe = "";

        if (exercicio.series !== undefined) {
            quantidadeSeries = Number(exercicio.series);
            series = quantidadeSeries + " série(s)";
            totalSeries += quantidadeSeries;
        }

        if (exercicio.repeticoes !== undefined) {
            repeticoes = exercicio.repeticoes + " repetições";
        }

        if (exercicio.minutos !== undefined) {
            minutos = exercicio.minutos + " minutos";
            totalMinutos += Number(exercicio.minutos);
        }

        if (quantidadeSeries >= 4) {
            classe = "destaque";
        }

        linhas += `
            <tr class="${classe}">
                <td>${escaparHTML(exercicio.exercicio)}</td>
                <td>${series}</td>
                <td>${repeticoes}</td>
                <td>${minutos}</td>
            </tr>`;
    }

    let html = fs.readFileSync(
        __dirname + "/paginas/portal.html", "utf-8"
    );

    html = html.replace("{{NOME}}", () => escaparHTML(aluno.nome));
    html = html.replace("{{MATRICULA}}", () => escaparHTML(aluno.matricula));
    html = html.replace("{{FOCO}}", () => escaparHTML(aluno.foco));
    html = html.replace("{{TREINO}}", () => escaparHTML(aluno.treino));
    html = html.replace("{{TOTAL_EXERCICIOS}}", exercicios.length);
    html = html.replace("{{TOTAL_SERIES}}", totalSeries);
    html = html.replace("{{TOTAL_MINUTOS}}", totalMinutos);
    html = html.replace("{{EXERCICIOS}}", () => linhas);

    return html;
}

function processarLogin(requisicao, resposta) {
    let dados = "";

    requisicao.setEncoding("utf8");

    requisicao.on("data", function (parte) {
        dados += parte;
    });

    requisicao.on("end", function () {
        try {
            const formulario = new URLSearchParams(dados);
            const matricula = formulario.get("matricula");
            const senha = formulario.get("senha");
            const aluno = autenticar(matricula, senha);

            resposta.setHeader("Cache-Control", "no-store");

            if (aluno === null) {
                console.log("Acesso negado");
                enviarArquivo(
                    resposta,
                    "paginas/erro.html",
                    "text/html; charset=utf-8",
                    401
                );
            } else {
                console.log("Acesso autorizado: " + aluno.matricula);

                const html = gerarPortal(aluno);

                resposta.writeHead(200, {
                    "Content-Type": "text/html; charset=utf-8"
                });
                resposta.end(html);
            }
        } catch (erro) {
            console.error(erro.message);
            resposta.writeHead(500, {
                "Content-Type": "text/plain; charset=utf-8"
            });
            resposta.end("Erro interno do servidor.");
        }
    });
}

const servidor = http.createServer(function (requisicao, resposta) {
    if (requisicao.method === "GET") {
        if (requisicao.url === "/" || requisicao.url === "/index.html") {
            enviarArquivo(resposta, "index.html", "text/html; charset=utf-8");
            return;
        }

        if (requisicao.url === "/style.css") {
            enviarArquivo(resposta, "style.css", "text/css; charset=utf-8");
            return;
        }

        if (requisicao.url === "/app.js") {
            enviarArquivo(resposta, "app.js", "text/javascript; charset=utf-8");
            return;
        }
    }

    if (requisicao.method === "POST" && requisicao.url === "/login") {
        processarLogin(requisicao, resposta);
        return;
    }

    resposta.writeHead(404, {
        "Content-Type": "text/plain; charset=utf-8"
    });
    resposta.end("Página não encontrada.");
});

servidor.listen(3000, function () {
    console.log("Servidor iniciado em http://localhost:3000");
});
