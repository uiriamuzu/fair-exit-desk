/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/depth_feed.json`.
 */
export type DepthFeed = {
  "address": "5o62YZXBhizBKaHFKzBtbFdVhZRrqpT2wLUWbwfrE4Kf",
  "metadata": {
    "name": "depthFeed",
    "version": "0.1.0",
    "spec": "0.1.0"
  },
  "instructions": [
    {
      "name": "checkPrice",
      "discriminator": [
        167,
        85,
        209,
        192,
        115,
        173,
        239,
        176
      ],
      "accounts": [
        {
          "name": "config"
        },
        {
          "name": "feed"
        }
      ],
      "args": [
        {
          "name": "mint",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "initConfig",
      "discriminator": [
        23,
        235,
        115,
        232,
        168,
        96,
        1,
        231
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true
        },
        {
          "name": "program"
        },
        {
          "name": "programData"
        },
        {
          "name": "config",
          "writable": true
        },
        {
          "name": "systemProgram"
        }
      ],
      "args": [
        {
          "name": "keeper",
          "type": "pubkey"
        },
        {
          "name": "maxStalenessSlots",
          "type": "u64"
        }
      ]
    },
    {
      "name": "priceStatus",
      "docs": [
        "A caller that needs to persist a pause can receive a risk verdict by CPI.",
        "Invalid account substitutions remain instruction errors."
      ],
      "discriminator": [
        146,
        30,
        54,
        232,
        148,
        173,
        21,
        24
      ],
      "accounts": [
        {
          "name": "config"
        },
        {
          "name": "feed"
        }
      ],
      "args": [
        {
          "name": "mint",
          "type": "pubkey"
        }
      ],
      "returns": "bool"
    },
    {
      "name": "refreshDemoFeed",
      "docs": [
        "The freshly generated base mint signs for its own devnet fixture. The",
        "demo pool and initial reference are pinned for subsequent refreshes."
      ],
      "discriminator": [
        176,
        8,
        104,
        191,
        114,
        228,
        10,
        115
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "mint",
          "signer": true
        },
        {
          "name": "pool"
        },
        {
          "name": "feed",
          "writable": true
        },
        {
          "name": "systemProgram"
        }
      ],
      "args": [
        {
          "name": "quoteMint",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "upsertFeed",
      "discriminator": [
        85,
        18,
        139,
        71,
        43,
        68,
        2,
        156
      ],
      "accounts": [
        {
          "name": "keeper",
          "writable": true,
          "signer": true
        },
        {
          "name": "config"
        },
        {
          "name": "feed",
          "writable": true
        },
        {
          "name": "systemProgram"
        }
      ],
      "args": [
        {
          "name": "params",
          "type": {
            "defined": {
              "name": "feedParams"
            }
          }
        }
      ]
    }
  ],
  "accounts": [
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
      "name": "priceChecked",
      "discriminator": [
        179,
        205,
        37,
        132,
        223,
        39,
        65,
        248
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "invalidConfig",
      "msg": "Invalid feed configuration"
    },
    {
      "code": 6001,
      "name": "stale",
      "msg": "Feed is stale"
    },
    {
      "code": 6002,
      "name": "badHealth",
      "msg": "Feed health blocks settlement"
    },
    {
      "code": 6003,
      "name": "outOfBand",
      "msg": "Live spot outside configured band"
    },
    {
      "code": 6004,
      "name": "wrongPool",
      "msg": "Pool account, mint or owner mismatch"
    },
    {
      "code": 6005,
      "name": "noLiquidity",
      "msg": "Pool has no usable liquidity"
    },
    {
      "code": 6006,
      "name": "priceOverflow",
      "msg": "Price cannot be represented"
    }
  ],
  "types": [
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
      "name": "feedParams",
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
            "name": "inputsHash",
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
      "name": "priceChecked",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "spotQ64",
            "type": "u128"
          },
          {
            "name": "ok",
            "type": "bool"
          },
          {
            "name": "reason",
            "type": "u32"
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
