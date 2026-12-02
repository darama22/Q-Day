/**
 * Inspector texts: what each component of a dilution refrigerator is for.
 * Qualitative, textbook-level descriptions; no device-specific numbers.
 */
export interface PartInfo {
  en: { name: string; text: string };
  es: { name: string; text: string };
}

export const PARTS: Record<string, PartInfo> = {
  pulseTube: {
    en: { name: 'Pulse-tube cryocooler', text: 'Cools the first two stages with oscillating helium gas, without a bath of liquid helium. Its regenerator tubes reach down to the 50 K and 4 K plates; its vibrations are one reason the qubits need careful isolation.' },
    es: { name: 'Criorrefrigerador de tubo de pulsos', text: 'Enfría las dos primeras etapas con helio gaseoso que oscila, sin baño de helio líquido. Sus tubos regeneradores bajan hasta las placas de 50 K y 4 K; sus vibraciones son una de las razones por las que los qubits necesitan un aislamiento cuidadoso.' },
  },
  pumpLine: {
    en: { name: 'Still pumping line', text: 'Large-bore line through which the still is pumped to keep the helium-3 circulating. Corrugated bellows decouple pump vibrations from the instrument.' },
    es: { name: 'Línea de bombeo del destilador', text: 'Conducto de gran diámetro por el que se bombea el destilador para que el helio-3 siga circulando. Los fuelles corrugados aíslan el instrumento de las vibraciones de las bombas.' },
  },
  coax: {
    en: { name: 'Semi-rigid coaxial lines', text: 'Carry microwave control pulses down to the qubits and the readout signal back up. Low-conductivity alloys and superconducting sections limit the heat they bring into the cold stages.' },
    es: { name: 'Líneas coaxiales semirrígidas', text: 'Llevan los pulsos de microondas hasta los qubits y suben la señal de lectura. Las aleaciones de baja conductividad y los tramos superconductores limitan el calor que introducen en las etapas frías.' },
  },
  attenuator: {
    en: { name: 'Attenuators', text: 'Placed on the drive lines at several stages, they absorb thermal noise coming from warmer stages, so that what reaches the chip is the intended pulse and not room-temperature noise.' },
    es: { name: 'Atenuadores', text: 'Colocados en las líneas de control en varias etapas, absorben el ruido térmico que baja de las etapas más calientes, para que al chip llegue el pulso deseado y no ruido de temperatura ambiente.' },
  },
  hemt: {
    en: { name: 'HEMT amplifier', text: 'A low-noise transistor amplifier on the 4 K stage that boosts the faint readout signal on its way to the room-temperature electronics.' },
    es: { name: 'Amplificador HEMT', text: 'Amplificador de transistor de bajo ruido en la etapa de 4 K que refuerza la débil señal de lectura camino de la electrónica a temperatura ambiente.' },
  },
  flex: {
    en: { name: 'Flexible ribbon wiring', text: 'Flat polyimide cables that pack many signal lines into one ribbon. Dense wiring like this is one of the engineering routes towards systems with many more qubits.' },
    es: { name: 'Cableado flexible plano', text: 'Cables planos de poliimida que agrupan muchas líneas de señal en una sola cinta. Un cableado denso así es una de las vías de ingeniería hacia sistemas con muchos más qubits.' },
  },
  g10: {
    en: { name: 'G10 support tubes', text: 'Fibreglass-epoxy standoffs that hold each plate below the previous one while conducting very little heat between them.' },
    es: { name: 'Soportes de G10', text: 'Separadores de fibra de vidrio y epoxi que sostienen cada placa bajo la anterior conduciendo muy poco calor entre ellas.' },
  },
  strap: {
    en: { name: 'Thermal strap', text: 'Braided copper link that anchors a component to a plate thermally while staying flexible, so vibrations and contraction are not transmitted.' },
    es: { name: 'Trenza térmica', text: 'Enlace de cobre trenzado que ancla térmicamente un componente a una placa y sigue siendo flexible, para no transmitir vibraciones ni contracciones.' },
  },
  still: {
    en: { name: 'Still', text: 'Helium-3 evaporates here from the helium mixture. Pumping on the still drives the circulation that powers the whole dilution cycle.' },
    es: { name: 'Destilador (still)', text: 'Aquí se evapora el helio-3 de la mezcla de helio. Bombear el destilador impulsa la circulación que mueve todo el ciclo de dilución.' },
  },
  heatEx: {
    en: { name: 'Heat exchanger', text: 'Pre-cools the returning helium-3 with the cold outgoing flow. Efficient heat exchange is what lets the system reach millikelvin temperatures.' },
    es: { name: 'Intercambiador de calor', text: 'Preenfría el helio-3 que vuelve con el flujo frío que sale. Un buen intercambio de calor es lo que permite llegar a temperaturas de milikelvin.' },
  },
  mixing: {
    en: { name: 'Mixing chamber', text: 'The coldest place in the instrument: helium-3 crossing from a concentrated into a dilute phase absorbs heat. The qubits are mounted just below.' },
    es: { name: 'Cámara de mezcla', text: 'El punto más frío del instrumento: el helio-3 que pasa de una fase concentrada a una diluida absorbe calor. Los qubits se montan justo debajo.' },
  },
  circulator: {
    en: { name: 'Circulators and isolators', text: 'Non-reciprocal microwave components: they let the readout signal travel out while blocking noise that would travel back towards the qubits.' },
    es: { name: 'Circuladores y aisladores', text: 'Componentes de microondas no recíprocos: dejan salir la señal de lectura y bloquean el ruido que volvería hacia los qubits.' },
  },
  twpa: {
    en: { name: 'Parametric amplifier', text: 'A superconducting amplifier operating close to the quantum limit: the first, almost noiseless amplification of the readout. Kept inside a magnetic-shield can.' },
    es: { name: 'Amplificador paramétrico', text: 'Amplificador superconductor que opera cerca del límite cuántico: la primera amplificación, casi sin ruido, de la lectura. Va dentro de un blindaje magnético.' },
  },
  irFilter: {
    en: { name: 'Infrared filters', text: 'Absorb stray infrared radiation travelling down the lines, which could break Cooper pairs in the superconducting chip and cause errors.' },
    es: { name: 'Filtros infrarrojos', text: 'Absorben la radiación infrarroja que baja por las líneas y que podría romper pares de Cooper en el chip superconductor y causar errores.' },
  },
  thermometer: {
    en: { name: 'Thermometer', text: 'Resistive sensors on every stage report its temperature, so that the cool-down and the base temperature can be monitored.' },
    es: { name: 'Termómetro', text: 'Sensores resistivos en cada etapa informan de su temperatura, para vigilar el enfriamiento y la temperatura base.' },
  },
  sampleBox: {
    en: { name: 'Sample enclosure', text: 'Copper box that holds the chip, anchors it thermally to the mixing chamber and shields it from radiation. In real systems it also sits inside magnetic shielding.' },
    es: { name: 'Caja de muestra', text: 'Caja de cobre que sostiene el chip, lo ancla térmicamente a la cámara de mezcla y lo protege de la radiación. En sistemas reales va además dentro de un blindaje magnético.' },
  },
  loom: {
    en: { name: 'DC wiring loom', text: 'Bundles of twisted-pair wires for thermometers, heaters and DC bias lines. Twisting the pairs rejects magnetic pick-up; resistive alloys keep the heat load low.' },
    es: { name: 'Mazo de cableado DC', text: 'Haces de pares trenzados para termómetros, calentadores y líneas de polarización DC. Trenzar los pares rechaza las interferencias magnéticas; las aleaciones resistivas reducen el calor que entra.' },
  },
  coupler: {
    en: { name: 'Directional couplers and bias tees', text: 'Small microwave components that combine or split signals on the lines, for instance to add a DC bias to a drive line or to tap a fraction of a signal.' },
    es: { name: 'Acopladores direccionales y bias tees', text: 'Pequeños componentes de microondas que combinan o separan señales en las líneas, por ejemplo para añadir una polarización DC a una línea de control o tomar una fracción de una señal.' },
  },
  shield: {
    en: { name: 'Magnetic shield', text: 'A can of high-permeability alloy around the sample. Stray magnetic fields would trap flux in the superconducting circuits and degrade the qubits. Shown cut away here.' },
    es: { name: 'Blindaje magnético', text: 'Una lata de aleación de alta permeabilidad alrededor de la muestra. Los campos magnéticos parásitos atraparían flujo en los circuitos superconductores y degradarían los qubits. Aquí se muestra cortada.' },
  },
  circulator2: {
    en: { name: 'Isolator bank', text: 'A second row of non-reciprocal components on the readout lines: each extra stage of isolation further blocks noise travelling back towards the qubits.' },
    es: { name: 'Banco de aisladores', text: 'Una segunda fila de componentes no recíprocos en las líneas de lectura: cada etapa extra de aislamiento bloquea un poco más el ruido que vuelve hacia los qubits.' },
  },
  sampleStage: {
    en: { name: 'Additional sample stage', text: 'Dilution refrigerators often cool several devices in the same run: extra copper holders hang from the mixing chamber, each thermally anchored and wired separately.' },
    es: { name: 'Portamuestras adicional', text: 'Los criostatos de dilución suelen enfriar varios dispositivos en la misma tanda: de la cámara de mezcla cuelgan soportes de cobre adicionales, cada uno anclado térmicamente y cableado por separado.' },
  },
};
