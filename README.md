# Próxima Parada • Grande BH

**[Jogar no navegador](https://christianmassif78.github.io/ProximaParada/)** · [Baixar a versão 0.1.0](https://github.com/christianmassif78/ProximaParada/archive/refs/tags/v0.1.0.zip)

Qual linha você gostaria de ver passando pelo seu bairro? Desenhe o itinerário no mapa da Grande BH, escolha os horários e veja os ônibus circularem. Depois, embarque ou assuma o volante.

![Editor de linhas no mapa da Grande BH](assets/editor.png)

## Primeira viagem

1. No computador, abra o jogo em um navegador recente com WebGL 2. O carregamento inicial transfere cerca de 30 MB antes da compressão.
2. Escolha **Nova linha**, defina número e nome e clique no mapa para posicionar pelo menos duas paradas. Use **Passagem** para orientar o percurso entre elas.
3. Clique em **Salvar e operar**. Em **Minhas**, você pode editar ou excluir a linha. **Retirar da rede** só interrompe a operação.
4. Selecione **Embarcar** ou **Dirigir**. No modo motorista, use ↑ para acelerar, ↓ para frear e espaço para abrir e fechar as portas a até 18 m do ponto. A direção segue o traçado.

Arraste para explorar e use a roda do mouse para aproximar. Clique no relógio para alternar entre intervalos simulados e partidas de referência do GTFS. Use **•••** para consultar paradas e horários.

### Suas linhas

O navegador guarda as criações e o diário por perfil e endereço. Para transferir linhas da versão local para o site, use **Exportar** na versão de origem e **Importar** na de destino. O arquivo JSON contém apenas as linhas. Limpar os dados do site apaga o progresso local.

## Jogar localmente

Extraia o ZIP e abra um terminal na pasta que contém `index.html`. Com Python 3, execute:

```sh
python3 -m http.server 18937 --bind 127.0.0.1
```

No Windows, substitua `python3` por `py -3`. Acesse `http://127.0.0.1:18937/` e encerre com Ctrl+C. Todos os recursos do jogo estão no pacote. Abrir o HTML diretamente pelo gerenciador de arquivos impede o carregamento dos dados.

## Cobertura e créditos

Jogo independente com **326 números de linha e 837 itinerários** convencionais e suplementares de BH. A cobertura metropolitana é parcial. Há dez itinerários regionais do OpenStreetMap com paradas simuladas e 16 itinerários intermunicipais fictícios (M110 a M124, ida e volta). O roteamento pode ignorar restrições de conversão. Os veículos são simulados; consulte os operadores para viagens reais.

- Mapa e bases derivadas em `data/` (exceto `lines.json`): © [colaboradores do OpenStreetMap](https://www.openstreetmap.org/copyright), sob [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Recorte do [Sudeste via Geofabrik](https://download.geofabrik.de/south-america/brazil/sudeste.html), dezembro de 2026. As alturas de edifícios podem ser estimadas. As bases transformadas estão disponíveis neste repositório.
- `data/lines.json`: referência GTFS SUMOB / Bus2 de março de 2026, processada a partir dos [arquivos convencionais e suplementares](https://github.com/Geovana28/bh-transit-ai/tree/0e9726a5071652929f57fffdcc279f6a455538f6/data) disponibilizados por Geovana Silva ([licença do repositório de origem](assets/BH-TRANSIT-LICENSE)).
- [Three.js](assets/THREE-LICENSE) e [Manrope](assets/OFL.txt) mantêm suas licenças. A [licença MIT](LICENSE) do projeto cobre o código original.

## Desenvolvimento

Aplicação estática em JavaScript. `city.js` renderiza o mapa, `router.js` calcula caminhos em um Web Worker e `game.js` controla o editor e a simulação. Os scripts Python em `tools/` preparam os dados. Para testar no Linux com Chromium em `/usr/bin/chromium`, instale `playwright` no ambiente Python e rode `python3 tools/test.py` com o servidor local ativo.
