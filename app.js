const formulario = document.querySelector("form");
const mensagem = document.querySelector("#mensagem");
const botao = formulario?.querySelector('button[type="submit"]');

if (formulario && mensagem) {
    formulario.addEventListener("submit", function (evento) {
        const matricula = formulario.elements.matricula.value.trim();
        const senha = formulario.elements.senha.value;

        if (!matricula || !senha) {
            evento.preventDefault();
            mensagem.textContent = "Preencha a matrícula e a senha.";
            return;
        }

        mensagem.textContent = "Consultando o servidor...";
        if (botao) {
            botao.disabled = true;
            botao.textContent = "Aguarde...";
        }
    });
}
