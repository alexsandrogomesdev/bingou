// STYLES
import { useMemo, useState, memo, type Dispatch, type SetStateAction, type SubmitEvent } from "react";
import styles from "./NewModality.module.css";
import { Sparkles, X } from "lucide-react";

// HOOKS
import type { ModalitiesInterface } from "../types/pack";

// COMPONENTS
interface Props {
  setShowNewModality: Dispatch<SetStateAction<boolean>>;
  setModalitiesTemp: Dispatch<SetStateAction<ModalitiesInterface[]>>;
  setHasChanges: Dispatch<SetStateAction<boolean>>;
}
const NewModality = ({ setShowNewModality, setModalitiesTemp, setHasChanges }: Props) => {
  const columns = useMemo(() => {
    const cols: number[][] = [[], [], [], [], []];
    for (let i = 0; i < 25; i++) {
      cols[Math.floor(i / 5)].push(i);
    }
    return cols;
  }, []);

  const [name, setName] = useState<string>("");
  const [ballLimit, setBallLimit] = useState<number>(0);
  const [ballQty, setBallQty] = useState<number>(0);
  const [type, setType] = useState<number>(1);
  const [pattern, setPattern] = useState<number[]>([]);

  const selectIndex = (index: number) => {
    if (index === 12) return;
    setPattern((prevPattern) => {
      if (prevPattern.includes(index)) {
        return prevPattern.filter((item) => item !== index);
      } else {
        return [...prevPattern, index];
      }
    });
    return;
  };

  const handleSaveNewModality = async (e: SubmitEvent) => {
    e.preventDefault();

    const newModality = {
      id: Math.floor(Date.now() / 1000),
      on: true,
      name: name,
      ballLimit: ballLimit,
      ballQty: ballQty,
      type: type,
      maps: [[1, ...pattern.sort((a, b) => a - b)]],
    };

    setModalitiesTemp((prev) => {
      return [...prev, newModality];
    });

    setShowNewModality(false);
    setHasChanges(true);
    return;
  };

  return (
    <section className={styles.section_new_modality}>
      <div className={`${styles.div_new_modality} custom_background`}>
        <nav className={styles.div_modalities_header}>
          <p>Nova Modalidade</p>
          <X
            onClick={() => setShowNewModality(false)}
            className={"button_close"}
            style={{ top: "-12px", right: "-12px" }}
          />
        </nav>
        <form onSubmit={(e) => handleSaveNewModality(e)} className={styles.form}>
          <div className={styles.div_input}>
            <label>Nome da modalidade</label>
            <span>Ex: Quina maluca</span>
            <input type="text" placeholder="" onChange={(e) => setName(e.target.value)} value={name} required />
          </div>

          <div className={styles.div_input}>
            <label>Tipo</label>
            <select value={type} onChange={(e) => setType(Number(e.target.value))}>
              <option value={1}>Padrão</option>
              <option value={2}>Marcar todas</option>
              <option value={3}>Marcar bolas</option>
            </select>
            {type === 1 && <span>Marque as bolas do padrão para ganhar.</span>}
            {type === 2 && <span>Você deve marcar todas as bolas chamadas para ganhar.</span>}
            {type === 3 && <span>Você deve marcar {ballLimit} bolas para ganhar.</span>}
          </div>

          {type === 1 && (
            <>
              <div className={styles.div_input}>
                <label>Até qual bola cantada?</label>
                <span>Ex: 10, até a décima bola cantada. 0 para ignorar.</span>
                <input
                  type="text"
                  inputMode={"numeric"}
                  value={ballLimit}
                  onChange={(e) => setBallLimit(Number(e.target.value))}
                  maxLength={2}
                  required
                />
              </div>

              <p>Padrão</p>
              <div className={styles.div_pattern}>
                {columns.map((column, index) => (
                  <ul key={`new_modality_column_${index}`} className={styles.ul_pattern}>
                    {column.map((number) => (
                      <li
                        key={`new_modality_column_${index}_${number}`}
                        onClick={() => selectIndex(number)}
                        className={`${pattern.includes(number) ? styles.selected_index : ""} ${
                          number === 12 ? styles.joker : ""
                        }`}
                      >
                        {number === 12 ? <Sparkles /> : ""}
                      </li>
                    ))}
                  </ul>
                ))}
              </div>
            </>
          )}

          {type === 2 && (
            <>
              <div className={styles.div_input}>
                <label>Quantas bolas?</label>
                <span>Ex: 10, bate se marcar as 10 primeiras bolas chamadas.</span>
                <input
                  type="text"
                  inputMode={"numeric"}
                  value={ballQty}
                  onChange={(e) => setBallQty(Number(e.target.value))}
                  maxLength={2}
                  required
                />
              </div>
            </>
          )}

          {type === 3 && (
            <>
              <div className={styles.div_input}>
                <label>Quantas bolas?</label>
                <span>Ex: 10, bate quando marcar 10 bolas.</span>
                <input
                  type="text"
                  inputMode={"numeric"}
                  value={ballQty}
                  onChange={(e) => setBallQty(Number(e.target.value))}
                  maxLength={2}
                  required
                />
              </div>

              <div className={styles.div_input}>
                <label>Até qual bola cantada?</label>
                <span>Ex: 20, até a vigésima bola cantada. 0 para ignorar.</span>
                <input
                  type="text"
                  inputMode={"numeric"}
                  value={ballLimit}
                  onChange={(e) => setBallLimit(Number(e.target.value))}
                  maxLength={2}
                  required
                />
              </div>
            </>
          )}

          <div className={styles.div_buttons}>
            <button type={"button"} onClick={() => setShowNewModality(false)}>
              Cancelar
            </button>
            <button>Salvar</button>
          </div>
        </form>
      </div>
    </section>
  );
};

export default memo(NewModality);
