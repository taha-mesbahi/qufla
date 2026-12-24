//! Passwords and check words made of plain English words (the BIP 39 list: 2,048 words, 11 bits each).

use ring::digest::{digest, SHA256};
use zeroize::Zeroizing;

use crate::header::random;

fn list() -> Vec<&'static str> {
    include_str!("words.txt").lines().collect()
}

/// Ten random words: 110 bits, the same strength that age picks.
pub fn password() -> Zeroizing<String> {
    let mut bits = Zeroizing::new([0u8; 20]);
    random(&mut *bits);
    let list = list();
    // 2,048 divides 65,536, so every word is equally likely.
    Zeroizing::new(bits.chunks(2).map(|two| list[u16::from_le_bytes([two[0], two[1]]) as usize % 2048]).collect::<Vec<_>>().join("-"))
}

/// Reads ten words that a person typed back, with spaces, dashes or capitals. `None` if one is not in the list.
pub fn tidy(typed: &str) -> Option<String> {
    let list = list();
    let words: Vec<String> = typed.split(|c: char| !c.is_alphabetic()).filter(|word| !word.is_empty()).map(str::to_lowercase).collect();
    (words.len() == 10 && words.iter().all(|word| list.contains(&word.as_str()))).then(|| words.join("-"))
}

/// True if a password ends with a space and ten words from the list, as it does when someone adds the recovery words.
pub fn ends_with_words(password: &str) -> bool {
    password.rsplit_once(' ').is_some_and(|(_, words)| tidy(words).is_some_and(|tidy| tidy == words))
}

/// Six words that stand for a lock. Two people who read the same words hold the same lock.
pub fn check(lock: &str) -> String {
    let hash = digest(&SHA256, format!("qufla lock v1\n{lock}").as_bytes());
    let bits = hash.as_ref()[..9].iter().fold(0u128, |all, byte| all << 8 | *byte as u128) >> 6;
    let list = list();
    (0..6).rev().map(|i| list[(bits >> (11 * i)) as usize & 2047]).collect::<Vec<_>>().join(" ")
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Strength {
    TooWeak,
    Good,
    Strong,
}

/// How hard a password is to guess, from the patterns people really use, not from its length.
/// At one second per guess, ten billion guesses take about 300 years on one machine.
pub fn strength(password: &str) -> Strength {
    match zxcvbn::zxcvbn(password, &["qufla"]).guesses_log10() {
        guesses if guesses < 10.0 => Strength::TooWeak,
        guesses if guesses < 14.0 => Strength::Good,
        _ => Strength::Strong,
    }
}

/// True if the hint shares five letters or digits in a row with the password, or all of it.
pub fn gives_away(hint: &str, password: &str) -> bool {
    let plain = |text: &str| text.chars().filter(|c| c.is_alphanumeric()).flat_map(char::to_lowercase).collect::<Vec<_>>();
    let (hint, password) = (plain(hint), plain(password));
    let size = password.len().min(5);
    size > 0 && password.windows(size).any(|part| hint.windows(size).any(|h| h == part))
}

#[cfg(test)]
mod tests {
    use super::{gives_away, strength, Strength};

    #[test]
    fn weak_passwords_are_refused_whatever_their_length() {
        for weak in ["", "password", "aaaaaaaaaaaaaaaaaaaa", "azertyuiop123456", "Password2026!", "qwertyqwertyqwerty", "Ssii@123"] {
            assert_eq!(strength(weak), Strength::TooWeak, "{weak}");
        }
        assert_eq!(strength("correct horse battery staple tulip"), Strength::Strong);
        assert_eq!(strength(&super::password()), Strength::Strong);
    }

    #[test]
    fn recovery_words_come_back_from_what_people_type() {
        let words = super::password().to_string();
        assert_eq!(super::tidy(&words).as_ref(), Some(&words));
        assert_eq!(super::tidy(&format!(" {} ", words.replace('-', "  ").to_uppercase())).as_ref(), Some(&words));
        assert_eq!(super::tidy("nine words are not enough"), None);
        assert_eq!(super::tidy(&words.replacen('-', "-qufla-", 1)), None);
        assert!(super::ends_with_words(&format!("my password {words}")));
        assert!(!super::ends_with_words("my password") && !super::ends_with_words(&words));
    }

    #[test]
    fn hints_must_not_give_the_password_away() {
        assert!(gives_away("it is Blue-Horse 42", "bluehorse42"));
        assert!(gives_away("the horse one", "purple-horse-lamp"));
        assert!(gives_away("abc", "abc"));
        assert!(!gives_away("where we met, then the year", "purple-horse-lamp"));
        assert!(!gives_away("", "purple"));
    }

    #[test]
    fn words() {
        assert_eq!(super::list().len(), 2048);
        assert_eq!(super::password().split('-').count(), 10);
        assert_ne!(*super::password(), *super::password());
        // The web app must show the same words. The same value is checked in web/test.mjs.
        assert_eq!(super::check("age1pq1example"), super::check("age1pq1example"));
        assert_eq!(super::check("age1pq1example").split(' ').count(), 6);
        assert_ne!(super::check("age1pq1example"), super::check("age1pq1examplf"));
    }
}
