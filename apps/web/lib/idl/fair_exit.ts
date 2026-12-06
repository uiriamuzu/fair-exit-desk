/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/fair_exit.json`.
 */
export type FairExit = {
  "address": "E9rRvnxncXEwwd1TZFfYyehHrzN4gAxGqkwpBDuheDnu",
  "metadata": {
    "name": "fairExit",
    "version": "0.1.0",
    "spec": "0.1.0"
  },
  "instructions": [
    {
      "name": "cancelLot",
      "discriminator": [
        163,
        16,
        141,
        83,
        136,
        45,
        122,
        222
      ],
      "accounts": [
        {
          "name": "seller",
          "signer": true
        },
        {
          "name": "lot",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "clear",
      "discriminator": [
        250,
        39,
        28,
        213,
        123,
        163,
        133,
        5
      ],
      "accounts": [
        {
          "name": "lot",
          "writable": true
        },
        {
          "name": "depthProgram"
        },
        {
          "name": "config"
        },
        {
          "name": "feed"
        }
      ],
      "args": []
    },
    {
      "name": "commitBid",
      "discriminator": [
        149,
        237,
        198,
        113,
        53,
        66,
        70,
        76
      ],
      "accounts": [
        {
          "name": "bidder",
          "writable": true,
          "signer": true
        },
        {
          "name": "lot",
          "writable": true
        },
        {
          "name": "bid",
          "writable": true
        },
        {
          "name": "quoteVault",
          "writable": true
        },
        {
          "name": "source",
          "writable": true
        },
        {
          "name": "tokenProgram"
        },
        {
          "name": "systemProgram"
        }
      ],
      "args": [
        {
          "name": "commitment",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        },
        {
          "name": "deposit",
          "type": "u64"
        }
      ]
    },
    {
      "name": "createLot",
      "discriminator": [
        127,
        218,
        254,
        227,
        228,
        250,
        69,
        159
      ],
      "accounts": [
        {
          "name": "seller",
          "writable": true,
          "signer": true
        },
        {
          "name": "mint"
        },
        {
          "name": "quoteMint"
        },
        {
          "name": "lot",
          "writable": true
        },
        {
          "name": "escrow",
          "writable": true
        },
        {
          "name": "quoteVault",
          "writable": true
        },
        {
          "name": "source",
          "writable": true
        },
        {
          "name": "depthProgram"
        },
        {
          "name": "config"
        },
        {
          "name": "feed"
        },
        {
          "name": "tokenProgram"
        },
        {
          "name": "systemProgram"
        }
      ],
      "args": [
        {
          "name": "terms",
          "type": {
            "defined": {
              "name": "terms"
            }
          }
        }
      ]
    },
    {
      "name": "guard",
      "discriminator": [
        73,
        21,
        84,
        69,
        18,
        53,
        224,
        187
      ],
      "accounts": [
        {
          "name": "lot",
          "writable": true
        },
        {
          "name": "depthProgram"
        },
        {
          "name": "config"
        },
        {
          "name": "feed"
        }
      ],
      "args": []
    },
    {
      "name": "revealBid",
      "discriminator": [
        48,
        73,
        28,
        255,
        202,
        126,
        236,
        196
      ],
      "accounts": [
        {
          "name": "bidder",
          "signer": true
        },
        {
          "name": "lot",
          "writable": true
        },
        {
          "name": "bid",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "price",
          "type": "u64"
        },
        {
          "name": "qty",
          "type": "u64"
        },
        {
          "name": "salt",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        }
      ]
    },
    {
      "name": "settleBid",
      "discriminator": [
        39,
        141,
        108,
        215,
        181,
        98,
        229,
        171
      ],
      "accounts": [
        {
          "name": "lot"
        },
        {
          "name": "bid",
          "writable": true
        },
        {
          "name": "escrow",
          "writable": true
        },
        {
          "name": "quoteVault",
          "writable": true
        },
        {
          "name": "baseDest",
          "writable": true
        },
        {
          "name": "quoteDest",
          "writable": true
        },
        {
          "name": "tokenProgram"
        }
      ],
      "args": []
    },
    {
      "name": "settleSeller",
      "discriminator": [
        66,
        139,
        161,
        78,
        224,
        114,
        2,
        163
      ],
      "accounts": [
        {
          "name": "seller",
          "signer": true
        },
        {
          "name": "lot",
          "writable": true
        },
        {
          "name": "escrow",
          "writable": true
        },
        {
          "name": "quoteVault",
          "writable": true
        },
        {
          "name": "baseDest",
          "writable": true
        },
        {
          "name": "quoteDest",
          "writable": true
        },
        {
          "name": "tokenProgram"
        }
      ],
      "args": [
        {
          "name": "reportHash",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "bid",
      "discriminator": [
        143,
        246,
        48,
        245,
        42,
        145,
        180,
        88
      ]
    },
    {
      "name": "config",
      "discriminator": [
        155,
        12,
        170,
        224,
        30,
        250,
        204,
        130
      ]
    },
    {
      "name": "lot",
      "discriminator": [
        2,
        198,
        93,
        153,
        205,
        31,
        101,
        252
      ]
    },
    {
      "name": "tokenFeed",
      "discriminator": [
        73,
        230,
        59,
        62,
        217,
        210,
        9,
        75
      ]
    }
  ],
  "events": [
    {
      "name": "guardUpdated",
      "discriminator": [
        70,
        123,
        151,
        211,
        24,
        14,
        27,
        213
      ]
    },
    {
      "name": "settled",
      "discriminator": [
        232,
        210,
        40,
        17,
        142,
        124,
        145,
        238
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "terms",
      "msg": "Invalid lot terms"
    },
    {
      "code": 6001,
      "name": "mint",
      "msg": "Wrong mint or decimals"
    },
    {
      "code": 6002,
      "name": "phase",
      "msg": "Instruction outside auction phase"
    },
    {
      "code": 6003,
      "name": "bidLimit",
      "msg": "Deposit or bid count invalid"
    },
    {
      "code": 6004,
      "name": "commitment",
      "msg": "Commitment mismatch"
    },
    {
      "code": 6005,
      "name": "deposit",
      "msg": "Deposit insufficient"
    },
    {
      "code": 6006,
      "name": "bidSet",
      "msg": "Complete unique bid set required"
    },
    {
      "code": 6007,
      "name": "arithmetic",
      "msg": "Amount overflow"
    }
  ],
  "types": [
    {
      "name": "bid",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "lot",
            "type": "pubkey"
          },
          {
            "name": "bidder",
            "type": "pubkey"
          },
          {
            "name": "commitment",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "deposit",
            "type": "u64"
          },
          {
            "name": "index",
            "type": "u8"
          },
          {
            "name": "revealedPrice",
            "type": "u64"
          },
          {
            "name": "revealedQty",
            "type": "u64"
          },
          {
            "name": "revealed",
            "type": "bool"
          },
          {
            "name": "filledQty",
            "type": "u64"
          },
          {
            "name": "charged",
            "type": "u64"
          },
          {
            "name": "settled",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "config",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "admin",
            "type": "pubkey"
          },
          {
            "name": "keeper",
            "type": "pubkey"
          },
          {
            "name": "maxStalenessSlots",
            "type": "u64"
          },
          {
            "name": "ruleVersion",
            "type": "u16"
          }
        ]
      }
    },
    {
      "name": "guardUpdated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "lot",
            "type": "pubkey"
          },
          {
            "name": "paused",
            "type": "bool"
          },
          {
            "name": "pauseCount",
            "type": "u16"
          },
          {
            "name": "commitEndTs",
            "type": "i64"
          },
          {
            "name": "revealEndTs",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "lot",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "seller",
            "type": "pubkey"
          },
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "quoteMint",
            "type": "pubkey"
          },
          {
            "name": "nonce",
            "type": "u64"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "decimals",
            "type": "u8"
          },
          {
            "name": "escrow",
            "type": "pubkey"
          },
          {
            "name": "quoteVault",
            "type": "pubkey"
          },
          {
            "name": "reservePrice",
            "type": "u64"
          },
          {
            "name": "dumpValueHint",
            "type": "u64"
          },
          {
            "name": "feedInputsHash",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "commitEndTs",
            "type": "i64"
          },
          {
            "name": "revealEndTs",
            "type": "i64"
          },
          {
            "name": "state",
            "type": {
              "defined": {
                "name": "phase"
              }
            }
          },
          {
            "name": "pauseCount",
            "type": "u16"
          },
          {
            "name": "pausedAt",
            "type": "i64"
          },
          {
            "name": "bidCount",
            "type": "u8"
          },
          {
            "name": "clearingPrice",
            "type": "u64"
          },
          {
            "name": "filledAmount",
            "type": "u64"
          },
          {
            "name": "sellerQuote",
            "type": "u64"
          },
          {
            "name": "forfeitBps",
            "type": "u16"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "reportHash",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          }
        ]
      }
    },
    {
      "name": "phase",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "open"
          },
          {
            "name": "revealing"
          },
          {
            "name": "paused"
          },
          {
            "name": "cleared"
          },
          {
            "name": "settled"
          },
          {
            "name": "cancelled"
          }
        ]
      }
    },
    {
      "name": "settled",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "lot",
            "type": "pubkey"
          },
          {
            "name": "clearingPrice",
            "type": "u64"
          },
          {
            "name": "filled",
            "type": "u64"
          },
          {
            "name": "bidders",
            "type": "u8"
          },
          {
            "name": "reportHash",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          }
        ]
      }
    },
    {
      "name": "terms",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "nonce",
            "type": "u64"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "reservePrice",
            "type": "u64"
          },
          {
            "name": "dumpValueHint",
            "type": "u64"
          },
          {
            "name": "commitEndTs",
            "type": "i64"
          },
          {
            "name": "revealEndTs",
            "type": "i64"
          },
          {
            "name": "forfeitBps",
            "type": "u16"
          }
        ]
      }
    },
    {
      "name": "tokenFeed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "quoteMint",
            "type": "pubkey"
          },
          {
            "name": "pools",
            "type": {
              "array": [
                "pubkey",
                4
              ]
            }
          },
          {
            "name": "poolKinds",
            "type": {
              "array": [
                "u8",
                4
              ]
            }
          },
          {
            "name": "poolCount",
            "type": "u8"
          },
          {
            "name": "refSpotQ64",
            "type": "u128"
          },
          {
            "name": "bandBps",
            "type": "u16"
          },
          {
            "name": "depthTokens",
            "type": {
              "array": [
                "u64",
                3
              ]
            }
          },
          {
            "name": "health",
            "type": "u8"
          },
          {
            "name": "updatedSlot",
            "type": "u64"
          },
          {
            "name": "inputsHash",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "ruleVersion",
            "type": "u16"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    }
  ]
};
