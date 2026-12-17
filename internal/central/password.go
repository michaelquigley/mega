package central

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"unicode"
	"unicode/utf8"

	"golang.org/x/crypto/argon2"
)

// the cost of a new password hash. each hash carries its own, so raising
// these leaves an older one readable until the password is next set.
const (
	hashMemory     = 19 * 1024 // KiB
	hashIterations = 2
	hashLanes      = 1
	hashLength     = 32
	saltLength     = 16
)

// the bounds on a login, held when it is set and when it is tried.
const (
	maxUsername = 64
	minPassword = 8
	maxPassword = 256
)

// PasswordHash is a salted Argon2id hash with the parameters that made it.
// memory is in KiB, and salt and hash are in hex.
type PasswordHash struct {
	Memory     uint32
	Iterations uint32
	Lanes      uint8
	Salt       string
	Hash       string
}

func newAccount(username, password string) (*Account, error) {
	username = strings.TrimSpace(username)
	if username == "" || utf8.RuneCountInString(username) > maxUsername || strings.ContainsFunc(username, unicode.IsControl) {
		return nil, fmt.Errorf("a username is 1 to %d characters, none a control character", maxUsername)
	}
	if n := utf8.RuneCountInString(password); n < minPassword || n > maxPassword {
		return nil, fmt.Errorf("a password is %d to %d characters", minPassword, maxPassword)
	}
	salt := make([]byte, saltLength)
	if _, err := rand.Read(salt); err != nil {
		return nil, fmt.Errorf("reading random bytes: %w", err)
	}
	h := PasswordHash{Memory: hashMemory, Iterations: hashIterations, Lanes: hashLanes, Salt: hex.EncodeToString(salt)}
	h.Hash = hex.EncodeToString(h.of(password, salt))
	return &Account{Username: username, Password: h}, nil
}

func (h PasswordHash) of(password string, salt []byte) []byte {
	return argon2.IDKey([]byte(password), salt, h.Iterations, h.Memory, h.Lanes, hashLength)
}

// check refuses parameters below the cost this build started with, and a
// salt or hash that is not whole.
func (h PasswordHash) check() error {
	salt, saltErr := hex.DecodeString(h.Salt)
	hash, hashErr := hex.DecodeString(h.Hash)
	if h.Memory < hashMemory || h.Iterations < hashIterations || h.Lanes < hashLanes ||
		saltErr != nil || len(salt) < saltLength || hashErr != nil || len(hash) != hashLength {
		return errors.New("the password hash is incomplete")
	}
	return nil
}

// matches reports whether these are the account's username and password. the
// password is hashed whichever is wrong, so the time taken says nothing
// about the username.
func (a *Account) matches(username, password string) bool {
	salt, _ := hex.DecodeString(a.Password.Salt)
	want, _ := hex.DecodeString(a.Password.Hash)
	passwordOK := subtle.ConstantTimeCompare(a.Password.of(password, salt), want)
	usernameOK := subtle.ConstantTimeCompare([]byte(strings.TrimSpace(username)), []byte(a.Username))
	return passwordOK&usernameOK == 1
}
