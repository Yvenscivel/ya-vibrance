# YA Vibrance

<p align="center">
  <strong>Screen color adjustments for GNOME: saturation, contrast, brightness and gamma, right in Quick Settings.</strong>
</p>

<p align="center">
  <a href="#português">Português</a> · <a href="#english">English</a> · <a href="#español">Español</a>
</p>

---

## Português

Telas de notebook baratas costumam ter cores lavadas. No Windows, o software da AMD ou da NVIDIA
deixa ajustar saturação e contraste, mas o GNOME não tem essa opção. O YA Vibrance adiciona um
botão **"Cor da tela"** nas configurações rápidas (o menu do canto superior), com quatro controles:

| Controle | Faixa | Para quê |
|---|---|---|
| Saturação | 100% a 200% | Cores mais vivas |
| Contraste | 80% a 140% | Mais separação entre claros e escuros |
| Brilho | −20% a +20% | Clareia ou escurece a imagem |
| Gama | 0,70 a 1,50 | Acima de 1,00, deixa os tons médios mais densos **sem apagar os pretos** |

Ponto de partida para tela lavada: gama 1,15–1,25, saturação 140–160%, contraste 100–105%.

- Diferente do truque com o ampliador de acessibilidade, a saturação passa de 100% e os detalhes
  escuros continuam visíveis.
- Funciona com qualquer placa de vídeo (Intel, AMD, NVIDIA), porque usa um shader do próprio GNOME.
- Com o botão desligado ou tudo no valor neutro, nada é processado e não há custo de bateria.
  Ligado, há um pequeno custo extra de GPU.
- Funciona nos dois monitores, inclusive com um app em tela cheia (vídeo, jogo, F11).
- As capturas de tela saem com as cores reais (como nos painéis AMD/NVIDIA); as gravações de tela
  mostram os ajustes.

### Instalação

Requer **GNOME 50**.

```sh
git clone https://github.com/Yvenscivel/ya-vibrance.git
cd ya-vibrance
gnome-extensions pack --force --podir=po --extra-source=COPYING
gnome-extensions install --force ya-vibrance@yvenscivel.github.io.shell-extension.zip
```

Depois, encerre a sessão e entre de novo (necessário no Wayland) e ative com:

```sh
gnome-extensions enable ya-vibrance@yvenscivel.github.io
```

---

## English

Cheap laptop panels often look washed out. On Windows, the AMD or NVIDIA control panel lets you
raise saturation and contrast; GNOME has no such option. YA Vibrance adds a **"Screen Color"**
toggle to Quick Settings with four sliders:

- **Saturation** (100–200%): more vivid colors.
- **Contrast** (80–140%): more separation between lights and darks.
- **Brightness** (−20% to +20%).
- **Gamma** (0.70–1.50): above 1.00 it deepens mid tones **without crushing blacks**.

A good start for a washed-out screen: gamma 1.15–1.25, saturation 140–160%, contrast 100–105%.
It works with any GPU, does nothing (and costs nothing) while off or neutral, and covers every
monitor, fullscreen apps included. Screenshots keep the real colors (like the AMD/NVIDIA panels);
screencasts show the adjustments.

Install (GNOME 50): run the commands in the Portuguese section above, log out and back in, then
`gnome-extensions enable ya-vibrance@yvenscivel.github.io`.

---

## Español

Las pantallas de portátiles económicos suelen verse deslavadas. YA Vibrance añade un botón
**"Color de la pantalla"** en los ajustes rápidos de GNOME con saturación (100–200%), contraste,
brillo y gamma. La gamma por encima de 1,00 hace los tonos medios más densos **sin aplastar los
negros**. Requiere GNOME 50; la instalación es igual que en la sección en portugués.

---

## License

GPL-3.0-or-later. See [COPYING](COPYING).
