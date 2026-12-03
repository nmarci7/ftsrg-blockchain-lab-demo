pragma circom 2.1.6;

include "circomlib/circuits/comparators.circom";
include "circomlib/circuits/bitify.circom";

// in != 0, enforced by exhibiting an inverse
template NonZero() {
    signal input in;
    signal inv;
    inv <-- in != 0 ? 1 / in : 0;
    in * inv === 1;
}

// Knowledge of an 8-queens placement that extends G public pre-placed queens.
// col[i] is the column of the queen in row i (private).
template Queens(N, G) {
    assert(N == 8);
    signal input col[N];        // private witness
    signal input givenRow[G];   // public: rows of the pre-placed queens
    signal input givenCol[G];   // public: their columns
    signal input nameHash;      // public: binds the proof to a nickname

    // every column index is in 0..7
    component rng[N];
    for (var i = 0; i < N; i++) {
        rng[i] = Num2Bits(3);
        rng[i].in <== col[i];
    }

    // no two queens share a column or a diagonal
    var P = N * (N - 1) / 2;
    component nz[P][3];
    var k = 0;
    for (var i = 0; i < N; i++) {
        for (var j = i + 1; j < N; j++) {
            nz[k][0] = NonZero();
            nz[k][0].in <== col[i] - col[j];
            nz[k][1] = NonZero();
            nz[k][1].in <== col[i] - col[j] - (j - i);
            nz[k][2] = NonZero();
            nz[k][2].in <== col[i] - col[j] + (j - i);
            k++;
        }
    }

    // the placement agrees with the public pre-placed queens
    component eq[G][N];
    signal pick[G][N];
    signal acc[G][N + 1];
    signal hit[G][N + 1];
    for (var g = 0; g < G; g++) {
        acc[g][0] <== 0;
        hit[g][0] <== 0;
        for (var i = 0; i < N; i++) {
            eq[g][i] = IsEqual();
            eq[g][i].in[0] <== givenRow[g];
            eq[g][i].in[1] <== i;
            pick[g][i] <== eq[g][i].out * col[i];
            acc[g][i + 1] <== acc[g][i] + pick[g][i];
            hit[g][i + 1] <== hit[g][i] + eq[g][i].out;
        }
        acc[g][N] === givenCol[g];
        hit[g][N] === 1;
    }

    // tie the nickname hash into the constraint system
    signal nameSq;
    nameSq <== nameHash * nameHash;
}

component main {public [givenRow, givenCol, nameHash]} = Queens(8, 2);
