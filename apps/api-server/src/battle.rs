use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BattleInput {
    #[serde(default)]
    attacker_power: f64,
    #[serde(default)]
    target_power: f64,
    #[serde(default = "default_terrain")]
    terrain: String,
    #[serde(default = "one")]
    attacker_tech: f64,
    #[serde(default = "one")]
    target_tech: f64,
    #[serde(default = "default_damage_rate")]
    damage_rate: f64,
    #[serde(default = "default_max_rounds")]
    max_rounds: f64,
    seed: Option<f64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct BattleResult {
    winner: &'static str,
    is_victory: bool,
    total_rounds: u32,
    attacker_initial_power: i64,
    target_initial_power: i64,
    attacker_final_power: i64,
    target_final_power: i64,
    attacker_pct: f64,
    target_pct: f64,
    log: Vec<String>,
    message: &'static str,
}

fn one() -> f64 {
    1.0
}

fn default_terrain() -> String {
    "normal".to_owned()
}

fn default_damage_rate() -> f64 {
    0.15
}

fn default_max_rounds() -> f64 {
    1000.0
}

pub fn simulate(input: &Value) -> Result<Value, Vec<Value>> {
    let parsed: BattleInput = match serde_json::from_value(input.clone()) {
        Ok(parsed) => parsed,
        Err(_) => {
            return Err(vec![serde_json::json!({
                "path": "",
                "message": "Expected an object with numeric battle parameters"
            })]);
        }
    };

    let mut issues = Vec::new();
    let mut issue = |path: &str, message: &str| {
        issues.push(serde_json::json!({ "path": path, "message": message }));
    };
    if !parsed.attacker_power.is_finite() || !(0.0..=10_000_000.0).contains(&parsed.attacker_power)
    {
        issue("attackerPower", "Number must be between 0 and 10000000");
    }
    if !parsed.target_power.is_finite() || !(0.0..=10_000_000.0).contains(&parsed.target_power) {
        issue("targetPower", "Number must be between 0 and 10000000");
    }
    if !["normal", "mountain", "pegunungan", "fortress", "benteng"]
        .contains(&parsed.terrain.as_str())
    {
        issue("terrain", "Invalid option");
    }
    if !parsed.attacker_tech.is_finite() || !(0.1..=10.0).contains(&parsed.attacker_tech) {
        issue("attackerTech", "Number must be between 0.1 and 10");
    }
    if !parsed.target_tech.is_finite() || !(0.1..=10.0).contains(&parsed.target_tech) {
        issue("targetTech", "Number must be between 0.1 and 10");
    }
    if !parsed.damage_rate.is_finite() || !(0.01..=1.0).contains(&parsed.damage_rate) {
        issue("damageRate", "Number must be between 0.01 and 1");
    }
    if !parsed.max_rounds.is_finite() || !(1.0..=10_000.0).contains(&parsed.max_rounds) {
        issue("maxRounds", "Number must be between 1 and 10000");
    }
    if !issues.is_empty() {
        return Err(issues);
    }

    let initial_attacker = parsed.attacker_power;
    let initial_target = parsed.target_power;
    let total = initial_attacker + initial_target;
    if total <= 0.0 {
        return serde_json::to_value(BattleResult {
            winner: "draw",
            is_victory: false,
            total_rounds: 0,
            attacker_initial_power: 0,
            target_initial_power: 0,
            attacker_final_power: 0,
            target_final_power: 0,
            attacker_pct: 50.0,
            target_pct: 50.0,
            log: vec!["Kekuatan kedua belah pihak 0. Pertempuran dibatalkan.".to_owned()],
            message: "Seri (Tidak ada kekuatan)",
        })
        .map_err(|_| Vec::new());
    }
    if initial_attacker > 0.0 && initial_target <= 0.0 {
        return serde_json::to_value(BattleResult {
            winner: "attacker",
            is_victory: true,
            total_rounds: 0,
            attacker_initial_power: initial_attacker.round() as i64,
            target_initial_power: 0,
            attacker_final_power: initial_attacker.round() as i64,
            target_final_power: 0,
            attacker_pct: 100.0,
            target_pct: 0.0,
            log: vec!["Pendudukan wilayah instan (Kekuatan Target 0).".to_owned()],
            message: "Kemenangan Mutlak Instan",
        })
        .map_err(|_| Vec::new());
    }
    if initial_attacker <= 0.0 && initial_target > 0.0 {
        return serde_json::to_value(BattleResult {
            winner: "target",
            is_victory: false,
            total_rounds: 0,
            attacker_initial_power: 0,
            target_initial_power: initial_target.round() as i64,
            attacker_final_power: 0,
            target_final_power: initial_target.round() as i64,
            attacker_pct: 0.0,
            target_pct: 100.0,
            log: vec!["Pasukan Penyerang 0 unit. Pertahanan Target tidak tersentuh.".to_owned()],
            message: "Kekalahan Instan",
        })
        .map_err(|_| Vec::new());
    }

    let mut rng = parsed.seed.map(SeededRng::new);
    let mut attacker = initial_attacker;
    let mut target = initial_target;
    let mut attacker_morale = 1.0;
    let mut target_morale = 1.0;
    let terrain_buff = match parsed.terrain.as_str() {
        "mountain" | "pegunungan" => 0.8,
        "fortress" | "benteng" => 0.7,
        _ => 1.0,
    };
    let max_rounds = parsed.max_rounds.floor() as u32;
    let mut log = Vec::new();
    let mut rounds = 0;
    while attacker > 0.0 && target > 0.0 && rounds < max_rounds {
        let atk_roll = rng
            .as_mut()
            .map(SeededRng::next)
            .unwrap_or_else(rand::random::<f64>);
        let tgt_roll = rng
            .as_mut()
            .map(SeededRng::next)
            .unwrap_or_else(rand::random::<f64>);
        let target_damage = attacker
            * parsed.damage_rate
            * (0.8 + atk_roll * 0.4)
            * parsed.attacker_tech
            * attacker_morale
            * terrain_buff;
        let attacker_damage = target
            * parsed.damage_rate
            * (0.8 + tgt_roll * 0.4)
            * parsed.target_tech
            * target_morale;
        target = (target - target_damage).max(0.0);
        attacker = (attacker - attacker_damage).max(0.0);
        if attacker_damage > target_damage {
            attacker_morale = (attacker_morale - 0.02).max(0.4);
            target_morale = (target_morale + 0.01).min(1.2);
        } else if target_damage > attacker_damage {
            target_morale = (target_morale - 0.02).max(0.4);
            attacker_morale = (attacker_morale + 0.01).min(1.2);
        }
        rounds += 1;
        if rounds <= 15 {
            log.push(format!(
                "Ronde {rounds}: Penyerang {} | Target {}",
                (attacker.round() as i64).to_formatted_string(),
                (target.round() as i64).to_formatted_string()
            ));
        }
    }
    let (winner, is_victory, message) = if attacker <= 0.0 && target <= 0.0 {
        ("draw", false, "Seri (Mutual Destruction)")
    } else if attacker <= 0.0 {
        ("target", false, "TARGET MENANG")
    } else if target <= 0.0 {
        ("attacker", true, "PENYERANG MENANG")
    } else if attacker > target {
        (
            "attacker",
            true,
            "PENYERANG MENANG (SISA KEKUATAN LEBIH BESAR)",
        )
    } else if attacker == target {
        (
            "target",
            false,
            "TARGET MENANG (KEKUATAN SAMA, PERTAHANAN BERTAHAN)",
        )
    } else {
        ("target", false, "TARGET MENANG (SISA KEKUATAN LEBIH BESAR)")
    };
    serde_json::to_value(BattleResult {
        winner,
        is_victory,
        total_rounds: rounds,
        attacker_initial_power: initial_attacker.round() as i64,
        target_initial_power: initial_target.round() as i64,
        attacker_final_power: attacker.round() as i64,
        target_final_power: target.round() as i64,
        attacker_pct: round_two(initial_attacker / total * 100.0),
        target_pct: round_two(initial_target / total * 100.0),
        log,
        message,
    })
    .map_err(|_| Vec::new())
}

fn round_two(value: f64) -> f64 {
    (value * 100.0).round() / 100.0
}

struct SeededRng(u32);

impl SeededRng {
    fn new(seed: f64) -> Self {
        Self(seed as u32)
    }

    fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x6d2b79f5);
        let mut value = self.0;
        value = (value ^ (value >> 15)).wrapping_mul(value | 1);
        value ^= value.wrapping_add((value ^ (value >> 7)).wrapping_mul(value | 61));
        (value ^ (value >> 14)) as f64 / 4_294_967_296.0
    }
}

trait NumberFormat {
    fn to_formatted_string(self) -> String;
}

impl NumberFormat for i64 {
    #[allow(clippy::manual_is_multiple_of)]
    fn to_formatted_string(self) -> String {
        let digits = self.to_string();
        let mut output = String::new();
        for (index, ch) in digits.chars().enumerate() {
            if index > 0 && (digits.len() - index) % 3 == 0 {
                output.push('.');
            }
            output.push(ch);
        }
        output
    }
}

#[cfg(test)]
mod tests {
    use super::simulate;
    use serde_json::json;

    #[test]
    fn seeded_battles_are_repeatable() {
        let input = json!({
            "attackerPower": 1200,
            "targetPower": 900,
            "terrain": "mountain",
            "attackerTech": 1.2,
            "targetTech": 1.1,
            "seed": 1234
        });
        assert_eq!(simulate(&input).unwrap(), simulate(&input).unwrap());
    }

    #[test]
    fn zero_power_battle_returns_draw() {
        let result = simulate(&json!({})).unwrap();
        assert_eq!(result["winner"], "draw");
        assert_eq!(result["totalRounds"], 0);
    }

    #[test]
    fn rejects_values_outside_the_route_schema() {
        let result = simulate(&json!({ "attackerPower": -1 }));
        assert!(result.is_err());
    }
}
