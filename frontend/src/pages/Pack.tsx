import { useEffect, useState, useCallback, useRef, memo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { GamepadDirectional, Gift, Grid3x3, Plus } from "lucide-react";

// STYLES
import styles from "./Pack.module.css";

// HOOKS
import { useMainContext } from "../hooks/useMainContext.tsx";
import { useFetch } from "../hooks/useFetch.tsx";

// FUNCTIONS

// COMPONENTS
import Card from "../components/Card.tsx";
import BallTable from "../components/BallTable.tsx";
import WinningCards from "../components/WinningCards.tsx";
import Modalities from "../components/Modalities.tsx";
import AddCards from "../components/AddCards.tsx";
import ExportButton from "../components/ExportButton.tsx";

// INTERFACES AND TYPES
import type {
  Cards,
  ModalitiesInterface,
  Winnings,
  PackType,
  WinningsObject,
  BodyUpdatePack,
  Goods,
} from "../types/pack.ts";
import Waiting from "../components/Waiting.tsx";
import BannerAds from "../components/BannerAds.tsx";
import { useGeneralContext } from "../contexts/GeneralContext.ts";

const Pack = () => {
  const { headerTitle, setHeaderTitle, setHeaderSubTitle, setAlert, getCards, setGetCards } = useMainContext();

  const { showAds, menuOpen } = useGeneralContext();

  const [cards, setCards] = useState<Cards[]>([]);

  const [packId, setPackId] = useState<string>("");
  const [packName, setPackName] = useState<string>("");
  const [modalities, setModalities] = useState<ModalitiesInterface[]>([]);
  const [balls, setBalls] = useState<Set<number>>(new Set([]));
  const [ballsToRender, setBallsToRender] = useState<Set<number>>(new Set([]));
  const [lastBall, setLastBall] = useState<number>(0);
  const [winnings, setWinnings] = useState<Winnings[]>([]);
  const [showWinnings, setShowWinnings] = useState<boolean>(false);
  const [showModalities, setShowModalities] = useState<boolean>(false);
  const [showBallTable, setShowBallTable] = useState<boolean>(false);
  const [showAddCards, setShowAddCards] = useState<boolean>(false);
  const [cardsAdded, setCardsAdded] = useState<boolean>(false);
  const [requestIsDone, setRequestIsDone] = useState<boolean>(false);
  const [goods, setGoods] = useState<Goods[]>([]);

  const prevStateRef = useRef({ winnings, balls, modalities, goods });

  const { request } = useFetch();
  const { id } = useParams();
  const navigate = useNavigate();

  useEffect(() => {
    window.scrollTo(0, 0);

    const getPack = async () => {
      if (!getCards && !cardsAdded) return;

      const response: PackType = await request(`/packs/${id}`, "GET");
      if (response.message === "Unauthorized") {
        navigate("/signin");
        return;
      }
      setRequestIsDone(true);

      if (response.message !== "ok") {
        setAlert({
          id: Date.now(),
          type: "error",
          message: response.message,
        });
        return;
      }

      setCards(response.result.cards);
      setPackId(response.result.id);
      setPackName(response.result.name);
      setHeaderTitle(response.result.name);
      setBalls(new Set(response.result.balls.data));
      setBallsToRender(new Set(response.result.balls.data));
      setGoods(response.result.goods);
      setWinnings(response.result.winnings);
      setModalities(response.result.modalities);
      setHeaderSubTitle(`${response.result.cards.length} cartelas`);
      setGetCards(false);
      setCardsAdded(false);
    };
    getPack();
  }, [
    id,
    request,
    cardsAdded,
    getCards,
    navigate,
    headerTitle,
    setGetCards,
    setHeaderTitle,
    setHeaderSubTitle,
    setAlert,
  ]);

  useEffect(() => {
    const prev = prevStateRef.current;

    const body: BodyUpdatePack = {};

    if (prev.balls !== balls) {
      body.balls = [...balls];
    }
    if (prev.modalities !== modalities) {
      body.modalities = modalities;
    }
    if (prev.goods !== goods) {
      body.goods = goods;
    }
    if (prev.winnings !== winnings) {
      body.winnings = winnings;
    }

    if (Object.keys(body).length > 0) {
      request(`/packs/${id}`, "PATCH", {}, body);
    }

    prevStateRef.current = { winnings, balls, modalities, goods };
  }, [request, id, balls, goods, modalities, winnings]);

  useEffect(() => {
    if (showWinnings || showBallTable || showModalities) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [showWinnings, showBallTable, showModalities]);

  const handleSelectBall = useCallback(
    async (ball: number) => {
      setLastBall(ball);

      const action: string = balls.has(ball) ? "REMOVE" : "ADD";

      setBalls((prevBalls) => {
        if (prevBalls.has(ball)) {
          return new Set([...prevBalls].filter((b) => b !== ball));
        } else {
          return new Set([...prevBalls, ball]);
        }
      });

      const updatedBalls: Set<number> = new Set(balls);
      if (action === "REMOVE") {
        updatedBalls.delete(ball);
      } else if (action === "ADD") {
        updatedBalls.add(ball);
      }

      // CHECK WINNINGS
      const tempWinnings: WinningsObject[] = [];

      const modalitiesLength = modalities.length;
      const cardsLength = cards.length;
      const goodBalls: Goods[] = [];

      for (let a = 0; a < modalitiesLength; a++) {
        // modality per modality

        if (modalities[a].on === false) continue; // modality off
        const ballLimit = modalities[a].ballLimit ?? 0;
        if (ballLimit > 0 && ballLimit < updatedBalls.size && (modalities[a].type === 1 || modalities[a].type === 2))
          continue;

        const cardsOnModality: WinningsObject = {
          modality: {
            id: modalities[a].id,
            name: modalities[a].name,
          },
          cards: [],
        };

        if (modalities[a].type === 3) {
          // not pattern
          for (let b = 0; b < cardsLength; b++) {
            const card = cards[b];
            // if (!card.numbers.data.includes(ball)) continue;
            const ballsMarkedOnCard = card.numbers.data
              .map((number) => updatedBalls.has(number))
              .filter((item) => item).length;
            if (ballsMarkedOnCard === ballLimit) {
              // wins
              cardsOnModality.cards.push({
                id: card.id,
                pattern: [...card.numbers.data.filter((n) => updatedBalls.has(n))],
                numbers: card.numbers.data,
              });
            } else if (ballsMarkedOnCard === ballLimit - 1) {
              // this is a good card
              const gds = card.numbers.data.filter((n) => !updatedBalls.has(n) && n !== 0); // any ball wins
              gds.forEach((n) => {
                goodBalls.push({
                  ball: n,
                  modality: modalities[a].name,
                  card: card.id,
                });
              });
            }
          }
        } else if (modalities[a].type === 2) {
          // not pattern
          for (let b = 0; b < cardsLength; b++) {
            const card = cards[b];
            // if (!card.numbers.data.includes(ball)) continue;
            const ballsMarkedOnCard = card.numbers.data
              .map((number) => updatedBalls.has(number))
              .filter((item) => item).length;
            if (ballsMarkedOnCard > 7) console.log(ballsMarkedOnCard);
            if (updatedBalls.size === ballsMarkedOnCard && updatedBalls.size === ballLimit) {
              // this card winning
              cardsOnModality.cards.push({
                id: card.id,
                pattern: [...updatedBalls],
                numbers: card.numbers.data,
              });
            } else if (updatedBalls.size === ballsMarkedOnCard && updatedBalls.size === ballLimit - 1) {
              // this card is a good card
              const gds = card.numbers.data.filter((n) => !updatedBalls.has(n) && n !== 0); // any ball wins
              gds.forEach((n) => {
                goodBalls.push({
                  ball: n,
                  modality: modalities[a].name,
                  card: card.id,
                });
              });
            }
          }
        } else if (modalities[a].type === 1) {
          const maps = modalities[a].maps;
          const mapsLength = maps.length;
          for (let b = 0; b < mapsLength; b++) {
            // map per map

            if (maps[b][0] === 0) continue; // map off
            const map = maps[b];

            for (let c = 0; c < cardsLength; c++) {
              // if (!cards[c].numbers.data.includes(ball)) continue; // the card has not the ball
              const card = cards[c];
              const pattern: number[] = [];
              const mapLength = map.length;
              for (let d = 1; d < mapLength; d++) {
                if (updatedBalls.has(card.numbers.data[map[d]])) {
                  pattern.push(card.numbers.data[map[d]]);
                }
              }

              if (mapLength - 1 === pattern.length && pattern.includes(ball)) {
                // wins
                // -1 because the first index is the control 0 or 1
                if (ballLimit === 0 || (ballLimit > 0 && ballLimit <= updatedBalls.size)) {
                  cardsOnModality.cards.push({
                    id: card.id,
                    pattern: pattern,
                    numbers: card.numbers.data,
                  });
                }
              } else if (mapLength - 1 - pattern.length === 1) {
                // good, miss 1 ball to win
                if (ballLimit === 0 || (ballLimit > 0 && ballLimit > updatedBalls.size)) {
                  for (let e = 1; e < mapLength; e++) {
                    if (!updatedBalls.has(card.numbers.data[map[e]])) {
                      goodBalls.push({
                        ball: card.numbers.data[map[e]],
                        modality: modalities[a].name,
                        card: cards[c].id,
                      });
                    }
                  }
                }
              }
            }
          }
        }

        if (cardsOnModality.cards.length > 0) {
          tempWinnings.push(cardsOnModality);
        }
      }

      setGoods(goodBalls);

      if (action === "REMOVE") {
        setWinnings((prevWinnings) => {
          return prevWinnings.filter((item) => item.ball !== ball);
        });
      } else if (action === "ADD" && tempWinnings.length >= 1) {
        setWinnings((prevWinnings) => {
          return [...prevWinnings, { ball: ball, winnings: tempWinnings }];
        });
        setTimeout(() => {
          setShowWinnings(true);
          setShowBallTable(false);
        }, 1);
      }

      setTimeout(() => {
        setBallsToRender(updatedBalls);
      }, 100);

      prevStateRef.current = { winnings, balls, modalities, goods };
    },
    [balls, cards, modalities, goods, winnings, prevStateRef, setGoods, setBallsToRender],
  );

  const handleRemoveCard = useCallback(
    async (id: number): Promise<boolean> => {
      if (!confirm(`A cartela (${id}) será removida`)) return false;

      const removeCard: { message: string } = await request(`/cards/${id}`, "DELETE", {}, {});
      if (removeCard.message === "ok") {
        setAlert({
          id: Date.now(),
          type: "success",
          message: "Cartela removida com sucesso!",
        });
        setCards((prevCards) => {
          return prevCards.filter((card) => card.id !== id);
        });
        return true;
      } else {
        setAlert({
          id: Date.now(),
          type: "error",
          message: "Falha ao remover cartela!",
        });
        return false;
      }
    },
    [request, setAlert],
  );

  const goodsByCard = (cardId: number) => {
    const map: number[] = [];

    for (const item of goods) {
      if (item.card !== cardId) continue;
      if (!map.includes(item.ball)) {
        map.push(item.ball);
      }
    }

    return map;
  };

  const handleShowAddCards = async () => {
    setShowAddCards(true);
    return;
  };

  return (
    <>
      {showAddCards && (
        <AddCards packId={id ? id : ""} setShowAddCards={setShowAddCards} setCardsAdded={setCardsAdded} />
      )}
      {showWinnings && (
        <WinningCards balls={balls} winnings={winnings} setShowWinnings={setShowWinnings} cards={cards} />
      )}
      {showModalities && (
        <Modalities setShowModalities={setShowModalities} modalities={modalities} setModalities={setModalities} />
      )}
      <section className={styles.section_pack}>
        <div className={styles.div_pack}>
          <div className={styles.div_actions}>
            <button onClick={() => setShowModalities(true)}>
              <GamepadDirectional />
              Padrões
            </button>
            <button onClick={() => setShowBallTable(true)} disabled={showBallTable}>
              <Grid3x3 />
              Bolas
            </button>
            <ExportButton cards={cards} packName={packName} packId={packId} />
            <button onClick={() => setShowWinnings(true)}>
              <Gift />
            </button>
          </div>

          {balls && id && showBallTable && (
            <BallTable
              balls={balls}
              handleSelectBall={handleSelectBall}
              setShowBallTable={setShowBallTable}
              goods={goods}
            />
          )}

          {!requestIsDone ? (
            <Waiting text={"Buscando cartelas do maço..."} style={{ marginTop: 120 }} />
          ) : (
            <>
              {cards.length === 0 ? (
                <div className={styles.div_no_cards}>
                  <p>Não há cartelas neste maço.</p>
                  <button onClick={() => setShowAddCards(true)}>
                    <Plus />
                  </button>
                </div>
              ) : (
                <div
                  className={`${styles.cards} ${
                    (showWinnings || showBallTable || showModalities) && styles.blockScroll
                  }`}
                >
                  {cards.map((card, index) => (
                    <Card
                      key={card.id}
                      index={index + 1}
                      id={card.id}
                      ball={lastBall}
                      balls={ballsToRender}
                      cardNumbers={card.numbers.data}
                      goodBalls={goodsByCard(card.id)}
                      handleRemoveCard={handleRemoveCard}
                    />
                  ))}
                </div>
              )}
            </>
          )}
          {balls.size === 0 && (
            <button
              className={`${styles.add_cards} ${showAds && styles.add_cards_with_ads}`}
              onClick={handleShowAddCards}
            >
              <Plus />
            </button>
          )}
        </div>
        {showAds && !menuOpen && <BannerAds margin={0} top={false} />}
      </section>
    </>
  );
};

export default memo(Pack);
