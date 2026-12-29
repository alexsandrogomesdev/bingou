import { useState, memo, type Dispatch, type SetStateAction } from "react";

// STYLES
import styles from "./Modalities.module.css";
import { X, ToggleRight, ToggleLeft, ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";

// HOOKS

// COMPONENTS
import NewPattern from "./NewPattern.tsx";
import ModalityPattern from "./ModalityPattern.tsx";
import NewModality from "./NewModality.tsx";

// TYPES
import type { ModalitiesInterface } from "../types/pack";
import { useMainContext } from "../hooks/useMainContext.tsx";
import { useGeneralContext } from "../contexts/GeneralContext.ts";
import Confirm from "./Confirm.tsx";
interface Props {
  setShowModalities: Dispatch<SetStateAction<boolean>>;
  modalities: ModalitiesInterface[];
  setModalities: Dispatch<SetStateAction<ModalitiesInterface[]>>;
}
interface Modality {
  id: number;
  on: boolean;
  name: string;
  ballLimit?: number;
  ballQty?: number;
  maps: Array<number[]>;
}
const Modalities = ({ setShowModalities, modalities, setModalities }: Props) => {
  const { setAlert } = useMainContext();
  const { showAds } = useGeneralContext();

  const [modalityToRemove, setModalityToRemove] = useState<Modality | null>(null);

  const [showNewPattern, setShowNewPattern] = useState<boolean>(false);
  const [modalityId, setModalityId] = useState<number>(0);
  const handleShowNewPattern = (modality: number) => {
    setModalityId(modality);
    setShowNewPattern(true);
    return;
  };

  const [openId, setOpenId] = useState<number>(0);
  const [showNewModality, setShowNewModality] = useState<boolean>(false);

  const [hasChanges, setHasChanges] = useState<boolean>(false);
  const [modalitiesTemp, setModalitiesTemp] = useState<ModalitiesInterface[]>(() => structuredClone(modalities));

  const changeModality = (modalityId: number, on: boolean) => {
    setModalitiesTemp((prev) => prev.map((item) => (item.id === modalityId ? { ...item, on: on } : item)));
    setHasChanges(true);
    return;
  };

  const changeMap = (modalityId: number, index: number, on: number) => {
    setModalitiesTemp((prev) =>
      prev.map((item) =>
        item.id === modalityId
          ? { ...item, maps: item.maps.map((map, i) => (i === index ? [(map[0] = on), ...map.slice(1)] : map)) }
          : item,
      ),
    );
    setHasChanges(true);
    return;
  };

  const changeBallLimit = (ball: string, id: number) => {
    const n: number = Number(ball.replace(/^\d+$/, ball));
    if (n > 75 || !/^\d+$/.test(String(n))) return;
    setModalitiesTemp((prev) => prev.map((item) => (item.id === id ? { ...item, ballLimit: n } : item)));
    setHasChanges(true);
    return;
  };
  const changeBallQty = (ball: string, id: number) => {
    const n: number = Number(ball.replace(/^\d+$/, ball));
    if (n > 75 || !/^\d+$/.test(String(n))) return;
    setModalitiesTemp((prev) => prev.map((item) => (item.id === id ? { ...item, ballQty: n } : item)));
    setHasChanges(true);
    return;
  };

  const changeModalityType = (type: number, id: number) => {
    setModalitiesTemp((prev) => prev.map((item) => (item.id === id ? { ...item, type: type } : item)));
    setHasChanges(true);
  };

  const removeModality = () => {
    setModalitiesTemp((prev) => {
      return prev.filter((m) => m.id !== modalityToRemove?.id);
    });
    setModalityToRemove(null);
    setHasChanges(true);
    return;
  };

  const [saveChanges, setSaveChanges] = useState<boolean>(false);
  const confirmChanges = () => {
    setModalities(structuredClone(modalitiesTemp));
    setSaveChanges(false);
    setHasChanges(false);
    setAlert({
      id: Math.floor(Math.random() * 10),
      type: "success",
      message: "Modalidades alteradas com sucesso.",
    });
    setShowModalities(false);
  };

  const close = () => {
    if (!hasChanges) {
      setShowModalities(false);
    } else {
      setSaveChanges(true);
    }
    return;
  };

  return (
    <>
      {showNewPattern && (
        <NewPattern
          modality={modalityId}
          setShowNewPattern={setShowNewPattern}
          modalitiesTemp={modalitiesTemp}
          setModalitiesTemp={setModalitiesTemp}
          setHasChanges={setHasChanges}
        />
      )}

      {modalityToRemove && (
        <Confirm
          text={`Você quer remover a modalidade: ${modalityToRemove.name} ?`}
          yes={removeModality}
          no={() => setModalityToRemove(null)}
        />
      )}

      {saveChanges && (
        <Confirm
          text={"Salvar todas as alterações feitas nas modalidades ?"}
          yes={confirmChanges}
          no={() => setShowModalities(false)}
          inverse={false}
        />
      )}

      {showNewModality && (
        <NewModality
          setShowNewModality={setShowNewModality}
          setModalitiesTemp={setModalitiesTemp}
          setHasChanges={setHasChanges}
        />
      )}

      <section className={styles.section_modalities}>
        <div className={`${styles.div_modalities} ${showAds && styles.div_modalities_with_ads} custom_background`}>
          <div className={styles.div_modalities_header}>
            <h3>Modalidades</h3>
            <button className={styles.new_modality} onClick={() => setShowNewModality(true)}>
              <Plus />
            </button>
            <X onClick={() => close()} className={"button_close"} style={{ top: "-12px", right: "-12px" }} />
          </div>
          <ul className={styles.ul_modalities}>
            {modalitiesTemp.map((modality) => (
              <li
                key={modality.id}
                className={`${styles.li_modality} ${modality.on ? styles.modality_on : ""} custom_background_2`}
              >
                <div>
                  <p>
                    {modality.name} {modality.ballLimit > 0 ? `(até ${modality.ballLimit} bolas)` : ""}
                  </p>
                  <div className={styles.modality_actions}>
                    {modality.on ? (
                      <ToggleRight
                        className={styles.modality_enabled}
                        onClick={() => changeModality(modality.id, false)}
                      />
                    ) : (
                      <ToggleLeft
                        className={styles.modality_disabled}
                        onClick={() => changeModality(modality.id, true)}
                      />
                    )}
                    <Trash2 className={styles.remove_modality} onClick={() => setModalityToRemove(modality)} />
                    {openId === modality.id ? (
                      <ChevronUp className={styles.open_close_modality} onClick={() => setOpenId(0)} />
                    ) : (
                      <ChevronDown className={styles.open_close_modality} onClick={() => setOpenId(modality.id)} />
                    )}
                  </div>
                </div>

                <div className={openId === modality.id ? styles.modality_details_show : styles.modality_details_hide}>
                  <div className={styles.modality_type}>
                    <label>Tipo</label>
                    <select
                      value={modality.type}
                      onChange={(e) => changeModalityType(Number(e.target.value), modality.id)}
                    >
                      <option value={1}>Padrão</option>
                      <option value={2}>Marcar todas</option>
                      <option value={3}>Marcar bolas</option>
                    </select>
                    {modality.type === 1 && <span>Marque as bolas do padrão para ganhar.</span>}
                    {modality.type === 2 && <span>Você deve marcar todas as bolas chamadas para ganhar.</span>}
                    {modality.type === 3 && <span>Você deve marcar {modality.ballLimit} bolas para ganhar.</span>}
                  </div>

                  {modality.type === 1 && (
                    <>
                      <div className={styles.ball_limit}>
                        <label>Até qual bola cantada?</label>
                        <span>Ex: 10, até a décima bola cantada. 0 para ignorar.</span>
                        <div>
                          <input
                            type={"text"}
                            inputMode={"numeric"}
                            value={modality.ballLimit}
                            onChange={(e) => changeBallLimit(e.target.value, modality.id)}
                          />
                        </div>
                      </div>

                      <div className={styles.modality_patterns}>
                        <button className={styles.new_pattern} onClick={() => handleShowNewPattern(modality.id)}>
                          <Plus />
                        </button>
                        {modality.maps.map((item, index) => (
                          <ModalityPattern
                            key={`modality_example_${index}`}
                            modality={modality.id}
                            map={item}
                            index={index}
                            changeMap={changeMap}
                          />
                        ))}
                      </div>
                    </>
                  )}

                  {modality.type === 2 && (
                    <>
                      <div className={styles.ball_limit}>
                        <label>Quantas bolas?</label>
                        <span>Ex: 10, bate se marcar as 10 primeiras bolas chamadas.</span>
                        <div>
                          <input
                            type={"text"}
                            inputMode={"numeric"}
                            value={modality.ballQty}
                            onChange={(e) => changeBallQty(e.target.value, modality.id)}
                          />
                        </div>
                      </div>
                    </>
                  )}

                  {modality.type === 3 && (
                    <>
                      <div className={styles.ball_limit}>
                        <label>Quantas bolas?</label>
                        <span>Ex: 10, bate se marcar as 10 primeiras bolas chamadas.</span>
                        <div>
                          <input
                            type={"text"}
                            inputMode={"numeric"}
                            value={modality.ballQty}
                            onChange={(e) => changeBallQty(e.target.value, modality.id)}
                          />
                        </div>
                      </div>

                      <div className={styles.ball_limit}>
                        <label>Até qual bola cantada?</label>
                        <span>Ex: 20, até a vigésima bola cantada. 0 para ignorar.</span>
                        <div>
                          <input
                            type={"text"}
                            inputMode={"numeric"}
                            value={modality.ballLimit}
                            onChange={(e) => changeBallLimit(e.target.value, modality.id)}
                          />
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
};

export default memo(Modalities);
